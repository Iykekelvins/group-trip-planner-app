import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import type { ApiError } from "@trip/shared";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { refreshTokens } from "../db/schema.js";

const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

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
      // Atomic "use once": only one request can flip used_at from NULL, even if two arrive together.
      const [current] = await tx
        .update(refreshTokens)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(refreshTokens.tokenHash, tokenHash),
            isNull(refreshTokens.usedAt),
            isNull(refreshTokens.revokedAt),
            gt(refreshTokens.expiresAt, new Date()),
          ),
        )
        .returning({ userId: refreshTokens.userId, familyId: refreshTokens.familyId });
      if (!current) return null;

      const refreshToken = await this.issue(tx, current.userId, current.familyId);
      return { userId: current.userId, refreshToken };
    });
    if (rotated) return rotated;

    // Rejected. If the token was already used, someone is replaying an old copy:
    // cancel the whole login, so neither the thief nor the real user can keep it going.
    const [known] = await this.db
      .select({ familyId: refreshTokens.familyId, usedAt: refreshTokens.usedAt })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash));
    if (known?.usedAt) await this.revokeFamily(known.familyId);
    throw invalidRefreshToken();
  }

  // Logout: cancels every token from this login. Unknown tokens are ignored (logging out twice is fine).
  async revoke(token: string): Promise<void> {
    const [known] = await this.db
      .select({ familyId: refreshTokens.familyId })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, hashToken(token)));
    if (known) await this.revokeFamily(known.familyId);
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  }
}
