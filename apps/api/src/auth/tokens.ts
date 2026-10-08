import { jwtVerify, SignJWT } from "jose";
import { env } from "../env.js";

const ACCESS_TOKEN_TTL = "15m";
const ALGORITHM = "HS256";
const secret = new TextEncoder().encode(env.JWT_SECRET);

// Short-lived: a JWT can't be revoked, so a stolen one only works until it expires.
// The payload is readable by anyone (it's signed, not encrypted): only the user id goes in.
export function signAccessToken(userId: string): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_TTL)
    .sign(secret);
}

// Returns the user id, or null for anything invalid: bad signature, expired, malformed.
// The algorithm is pinned: a token claiming "alg: none" or another algorithm is refused,
// a classic way to forge JWTs against libraries that trust the token's own header.
export async function verifyAccessToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: [ALGORITHM] });
    return typeof payload.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
}
