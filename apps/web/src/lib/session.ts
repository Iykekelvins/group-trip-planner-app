import "server-only";
import type { AuthTokens } from "@trip/shared";
import { cookies } from "next/headers";

// The login tokens live in httpOnly cookies on the web app's own domain: the browser stores and
// sends them, but page JavaScript can't read them, so an injected script can't steal a session.
// Only this server reads them, to call the API on the user's behalf.
const ACCESS = "access_token";
const REFRESH = "refresh_token";

const base = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // Sent when following a link to the app, not on cross-site form posts or embeds.
  sameSite: "lax",
  path: "/",
} as const;

// Matches the API's lifetimes: access tokens last 15 minutes, refresh tokens 30 days.
export async function saveSession(tokens: AuthTokens): Promise<void> {
  const jar = await cookies();
  jar.set(ACCESS, tokens.accessToken, { ...base, maxAge: 15 * 60 });
  jar.set(REFRESH, tokens.refreshToken, { ...base, maxAge: 30 * 24 * 60 * 60 });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(ACCESS);
  jar.delete(REFRESH);
}

export async function accessToken(): Promise<string | undefined> {
  return (await cookies()).get(ACCESS)?.value;
}

export async function refreshToken(): Promise<string | undefined> {
  return (await cookies()).get(REFRESH)?.value;
}
