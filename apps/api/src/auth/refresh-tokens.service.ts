import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import type { ApiError } from "@trip/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { refreshTokens } from "../db/schema.js";

const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// How long an already-used token may still be swapped, for requests that raced with the same one.
// 30 seconds, as in Okta's rotation default; a thief would also need to replay inside this window.
const REUSE_GRACE_MS = 30 * 1000;

// 32 random bytes: far too many possibilities to guess, so a plain SHA-256 is enough to store it
// (unlike a 6-digit login code, it can't be brute-forced from the hash).
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const invalidRefreshToken = () =>
  new UnauthorizedException({ error: "invalid_refresh_token", message: "Please log in again" } satisfies ApiError);

@Injectable()
export class RefreshTokensService {
  constructor(@Inject(DB) private readonly db: Db) {}

  // Starts a new family on login, or continues one on rotation.
  async issue(tx: Db | Tx, userId: string, familyId: string = randomUUID()): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    await tx.insert(refreshTokens).values({
      userId,
      familyId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    return token;
  }

  // Uses up a refresh token and returns its user plus a replacement token.
  async rotate(token: string): Promise<{ userId: string; refreshToken: string }> {
    const tokenHash = hashToken(token);

    const rotated = await this.db.transaction(async (tx) => {
      const [known] = await tx.select({ familyId: refreshTokens.familyId }).from(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));
      if (!known) return null;
      await lockFamily(tx, known.familyId);

      // Read again now that we hold the lock: a refresh or logout that just finished is visible.
      const [current] = await tx.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));
      const now = new Date();
      if (!current || current.revokedAt || current.expiresAt <= now) return null;

      if (current.usedAt && now.getTime() - current.usedAt.getTime() > REUSE_GRACE_MS) {
        // Used long ago: someone is replaying an old copy. Cancel the whole login, so neither
        // the thief nor the real user can keep it going.
        await revokeFamily(tx, current.familyId);
        return "replayed" as const;
      }
      // Within the grace window an already-used token gets another replacement: two requests
      // racing with the same token (two tabs, or several page prefetches) is normal, not theft.
      if (!current.usedAt) await tx.update(refreshTokens).set({ usedAt: now }).where(eq(refreshTokens.id, current.id));

      return { userId: current.userId, refreshToken: await this.issue(tx, current.userId, current.familyId) };
    });

    // Thrown after the transaction, so a replay's revocation is committed, not rolled back.
    if (!rotated || rotated === "replayed") throw invalidRefreshToken();
    return rotated;
  }

  // Logout: cancels every token from this login. Unknown tokens are ignored (logging out twice is fine).
  async revoke(token: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [known] = await tx
        .select({ familyId: refreshTokens.familyId })
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashToken(token)));
      if (!known) return;
      await lockFamily(tx, known.familyId);
      await revokeFamily(tx, known.familyId);
    });
  }
}

// One login at a time: rotating, the grace window and logout for the same family take turns.
// Without it, a refresh racing a logout could insert a new token after logout's UPDATE ran,
// leaving a live token in a logged-out family.
async function lockFamily(tx: Tx, familyId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`refresh:${familyId}`}))`);
}

async function revokeFamily(tx: Tx, familyId: string): Promise<void> {
  await tx
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
}
