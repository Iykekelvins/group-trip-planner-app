import { SignJWT } from "jose";
import { env } from "../env.js";

const ACCESS_TOKEN_TTL = "15m";
const secret = new TextEncoder().encode(env.JWT_SECRET);

// Short-lived: a JWT can't be revoked, so a stolen one only works until it expires.
// The payload is readable by anyone (it's signed, not encrypted): only the user id goes in.
export function signAccessToken(userId: string): Promise<string> {
  return new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_TTL)
    .sign(secret);
}
