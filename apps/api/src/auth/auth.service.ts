import { createHash, randomInt } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { loginCodes } from "../db/schema.js";
import { LoginCodeMailer } from "./login-code-mailer.js";

const CODE_TTL_MS = 10 * 60 * 1000;

export function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly mailer: LoginCodeMailer,
  ) {}

  async requestCode(email: string): Promise<void> {
    // randomInt is cryptographically secure and uniform; Math.random() is neither.
    const code = randomInt(0, 1_000_000).toString().padStart(6, "0");

    // Only the newest code works: older unused codes for this email are removed in the same
    // transaction, so there's never a moment with two valid codes.
    await this.db.transaction(async (tx) => {
      await tx.delete(loginCodes).where(and(eq(loginCodes.email, email), isNull(loginCodes.consumedAt)));
      await tx.insert(loginCodes).values({
        email,
        codeHash: hashCode(code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      });
    });

    await this.mailer.sendLoginCode(email, code);
  }
}
