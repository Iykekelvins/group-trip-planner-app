import type { AuthTokens } from "@trip/shared";
import { type NextRequest, NextResponse } from "next/server";
import { api } from "./lib/api";
import { ACCESS_COOKIE, REFRESH_COOKIE, writeSessionCookies } from "./lib/session-cookies";

// Keeps people logged in. Runs before a page renders (or a server action runs) when the
// 15-minute access cookie has expired but the 30-day refresh cookie is still there: swaps the
// refresh token for new ones, then hands them both to the browser (Set-Cookie) and to the page
// about to render (the request's Cookie header), so that page already sees the new access token.
// Pages can't do this themselves: cookies can only be set before rendering starts.
export async function proxy(request: NextRequest) {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken || request.cookies.has(ACCESS_COOKIE)) return NextResponse.next();

  const res = await api<AuthTokens>("/auth/refresh", { method: "POST", body: { refreshToken } });

  if (res.ok) {
    request.cookies.set(ACCESS_COOKIE, res.data.accessToken);
    request.cookies.set(REFRESH_COOKIE, res.data.refreshToken);
    const response = NextResponse.next({ request: { headers: request.headers } });
    writeSessionCookies(response.cookies, res.data);
    return response;
  }

  // The login is over (logged out elsewhere, expired, or revoked): forget it, so this isn't
  // retried on every request. Any other failure (API asleep or down) leaves the cookie for next time.
  if (res.status === 401) {
    request.cookies.delete(REFRESH_COOKIE);
    const response = NextResponse.next({ request: { headers: request.headers } });
    response.cookies.delete(REFRESH_COOKIE);
    return response;
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    {
      // Pages and server actions only: not Next's own files or anything with a file extension.
      source: "/((?!_next/static|_next/image|.*\\..*).*)",
      // Only when a refresh is actually due, so most requests skip the proxy entirely.
      // (Literal names: the matcher is read at build time. They match session-cookies.ts.)
      has: [{ type: "cookie", key: "refresh_token" }],
      missing: [{ type: "cookie", key: "access_token" }],
    },
  ],
};
