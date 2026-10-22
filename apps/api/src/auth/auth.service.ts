import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import type { ApiError, AuthTokens, VerifyCode, VerifyCodeResponse } from "@trip/shared";
import { and, desc, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { loginCodeRequests, loginCodes, users } from "../db/schema.js";
import { describeWindow, LOGIN_CODE_LIMITS, type RateLimit } from "./login-code-limits.js";
import { LoginCodeMailer } from "./login-code-mailer.js";
import { RefreshTokensService } from "./refresh-tokens.service.js";
import { EmailSendError } from "./resend-sender.js";
import { signAccessToken } from "./tokens.js";

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

// Wrong, expired, used up or locked all look the same from outside: no hints for an attacker.
const invalidCode = () =>
  new UnauthorizedException({
    error: "invalid_code",
    message: "That code is wrong or has expired",
  } satisfies ApiError);

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly mailer: LoginCodeMailer,
    private readonly refreshTokens: RefreshTokensService,
    @Inject(LOGIN_CODE_LIMITS) private readonly limits: RateLimit[],
  ) {}

  async requestCode(email: string, ip: string): Promise<{ demoCode?: string }> {
    // randomInt is cryptographically secure and uniform; Math.random() is neither.
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");

    await this.db.transaction(async (tx) => {
      // Lock this email until the transaction ends. Parallel requests for the same email queue up
      // here, so they can't all count "0 so far" and slip past the limit together.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email}))`);

      const exceeded = await this.exceededLimit(tx, email, ip);
      if (exceeded) {
        throw new HttpException(
          {
            error: "rate_limited",
            message: `Too many code requests. Try again in ${describeWindow(exceeded.windowSeconds)}.`,
          } satisfies ApiError,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      // Only accepted requests are logged, so being blocked doesn't extend the block.
      await tx.insert(loginCodeRequests).values({ email, ip });

      // Only the newest code works: older unused codes for this email are removed in the same
      // transaction, so there's never a moment with two valid codes.
      await tx.delete(loginCodes).where(and(eq(loginCodes.email, email), isNull(loginCodes.consumedAt)));
      await tx.insert(loginCodes).values({
        email,
        codeHash: hashCode(code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      });
    });

    try {
      await this.mailer.sendLoginCode(email, code, CODE_TTL_MS / 60_000);
    } catch (error) {
      if (!(error instanceof EmailSendError)) throw error;
      // The reason (bad key, unverified domain, Resend down) is for the logs, not for the visitor.
      // The request still counts toward the limits, so retries can't hammer the email service.
      this.logger.error(`Login code email to ${email} failed: ${error.message}`);
      throw new ServiceUnavailableException({
        error: "email_failed",
        message: "We couldn't send the email. Try again in a minute.",
      } satisfies ApiError);
    }
    return this.mailer.showsCode ? { demoCode: code } : {};
  }

  // Counts this email's and IP's recent requests for every limit in one query (one round trip),
  // using the database clock so app servers with drifting clocks can't skew the windows.
  private async exceededLimit(tx: Tx, email: string, ip: string): Promise<RateLimit | undefined> {
    if (this.limits.length === 0) return undefined;
    const longestWindow = Math.max(...this.limits.map((l) => l.windowSeconds));

    const counts = this.limits.map(
      (limit, i) =>
        sql`count(*) filter (where ${limit.scope === "email" ? sql`email = ${email}` : sql`ip = ${ip}`}
          and created_at > now() - make_interval(secs => ${limit.windowSeconds}))::int as ${sql.identifier(`c${i}`)}`,
    );
    const { rows } = await tx.execute<Record<string, number>>(sql`
      select ${sql.join(counts, sql`, `)}
      from ${loginCodeRequests}
      where (email = ${email} or ip = ${ip})
        and created_at > now() - make_interval(secs => ${longestWindow})
    `);

    const row = rows[0] ?? {};
    return this.limits.find((limit, i) => (row[`c${i}`] ?? 0) >= limit.max);
  }

  async verifyCode({ email, code, name }: VerifyCode): Promise<VerifyCodeResponse> {
    // 1. Claim an attempt BEFORE comparing. One atomic UPDATE checks the code is the newest,
    //    unused, unexpired and under the attempt limit, and counts the attempt. Ten parallel
    //    guesses can't all slip in before the counter moves.
    const newestCode = this.db
      .select({ id: loginCodes.id })
      .from(loginCodes)
      .where(and(eq(loginCodes.email, email), isNull(loginCodes.consumedAt)))
      .orderBy(desc(loginCodes.createdAt))
      .limit(1);
    const [claimed] = await this.db
      .update(loginCodes)
      .set({ attempts: sql`${loginCodes.attempts} + 1` })
      .where(
        and(
          inArray(loginCodes.id, newestCode),
          lt(loginCodes.attempts, MAX_ATTEMPTS),
          gt(loginCodes.expiresAt, new Date()),
        ),
      )
      .returning({ id: loginCodes.id, codeHash: loginCodes.codeHash });
    if (!claimed) throw invalidCode();

    // 2. Constant-time comparison: how long it takes doesn't reveal how much of the guess matched.
    const matches = timingSafeEqual(Buffer.from(claimed.codeHash, "hex"), Buffer.from(hashCode(code), "hex"));
    if (!matches) throw invalidCode();

    // 3. Use up the code, find or create the user, and start a refresh-token family: all or nothing.
    const { user, refreshToken } = await this.db.transaction(async (tx) => {
      const [existing] = await tx.select().from(users).where(eq(users.email, email));
      // Checked only after a correct code, so it can't be used to discover who has an account.
      // The code stays unused, so the person can retry with their name.
      if (!existing && !name) {
        throw new BadRequestException({
          error: "validation",
          message: "Tell us your name to finish signing up",
          issues: { name: ["Required for new accounts"] },
        } satisfies ApiError);
      }

      // "WHERE consumed_at IS NULL": if two requests race with the same correct code, only one wins.
      const [consumed] = await tx
        .update(loginCodes)
        .set({ consumedAt: new Date() })
        .where(and(eq(loginCodes.id, claimed.id), isNull(loginCodes.consumedAt)))
        .returning({ id: loginCodes.id });
      if (!consumed) throw invalidCode();

      const user = existing ?? (await tx.insert(users).values({ email, name: name! }).returning())[0]!;
      return { user, refreshToken: await this.refreshTokens.issue(tx, user.id) };
    });

    return {
      accessToken: await signAccessToken(user.id),
      refreshToken,
      user: { id: user.id, name: user.name, email: user.email },
    };
  }

  async refresh(token: string): Promise<AuthTokens> {
    const { userId, refreshToken } = await this.refreshTokens.rotate(token);
    return { accessToken: await signAccessToken(userId), refreshToken };
  }

  logout(token: string): Promise<void> {
    return this.refreshTokens.revoke(token);
  }
}
