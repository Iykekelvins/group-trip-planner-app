import type { AuthTokens } from "@trip/shared";

// The login tokens live in httpOnly cookies on the web app's own domain: the browser stores and
// sends them, but page JavaScript can't read them, so an injected script can't steal a session.
// Only this server reads them, to call the API on the user's behalf.
//
// Shared by server actions (session.ts) and proxy.ts, which set them through different APIs.
export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";

type CookieWriter = { set(name: string, value: string, options: object): unknown };

const base = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  // Sent when following a link to the app, not on cross-site form posts or embeds.
  sameSite: "lax",
  path: "/",
} as const;

export function writeSessionCookies(jar: CookieWriter, tokens: AuthTokens): void {
  // The access token lasts 15 minutes; its cookie goes a minute sooner, so the proxy refreshes
  // before the API would reject it mid-request.
  jar.set(ACCESS_COOKIE, tokens.accessToken, { ...base, maxAge: 14 * 60 });
  jar.set(REFRESH_COOKIE, tokens.refreshToken, { ...base, maxAge: 30 * 24 * 60 * 60 });
}
