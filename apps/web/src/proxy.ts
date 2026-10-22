import type { AuthTokens } from "@trip/shared";
import { type NextRequest, NextResponse } from "next/server";
import { api } from "./lib/api";
import { webEnv } from "./lib/env";
import { ACCESS_COOKIE, REFRESH_COOKIE, writeSessionCookies } from "./lib/session-cookies";

// Pages that need a login. Logged-out visitors are sent to /login here, as a plain HTTP redirect
// before anything renders. (A redirect from inside a streamed page leaves the client router holding
// a stale copy of the page, which it later shows hidden under the right URL.)
const APP_PREFIXES = ["/groups"];
const WAKE_PATHS = new Set(["/wake", "/waking"]);
const needsLogin = (path: string) => APP_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));

// Runs before a page renders (or a server action runs). Two jobs:
// 1. Keep people logged in: when the 15-minute access cookie has expired but the 30-day refresh
//    cookie is still there, swap the refresh token for new ones, then hand them both to the browser
//    (Set-Cookie) and to the page about to render (the request's Cookie header), so that page
//    already sees the new access token. Pages can't do this themselves: cookies can only be set
//    before rendering starts.
// 2. Send logged-out visitors to app pages to /login.
export async function proxy(request: NextRequest) {
  // Waking the API needs no login, and refreshing one here would wait for the API it's waking.
  if (WAKE_PATHS.has(request.nextUrl.pathname)) return NextResponse.next();
  const toLogin = needsLogin(request.nextUrl.pathname) ? NextResponse.redirect(new URL("/login", request.url)) : null;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return request.cookies.has(ACCESS_COOKIE) ? NextResponse.next() : (toLogin ?? NextResponse.next());
  if (request.cookies.has(ACCESS_COOKIE)) return NextResponse.next();

  // The API sleeps after 15 quiet minutes (Render free), and a refresh would then hold a blank tab
  // for up to a minute before any HTML is sent. Pages go to /waking instead, which explains the
  // wait and comes back here. Checked before refreshing: a refresh given up halfway would still
  // rotate the token on the API, and the new one would be lost.
  if (request.method === "GET" && !(await apiAwake())) {
    const waking = new URL("/waking", request.url);
    waking.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(waking);
  }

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
    const response = toLogin ?? NextResponse.next({ request: { headers: request.headers } });
    response.cookies.delete(REFRESH_COOKIE);
    return response;
  }
  return NextResponse.next();
}

// Awake = the health check answers within 3 seconds (it takes milliseconds when the API is up).
async function apiAwake(): Promise<boolean> {
  try {
    return (await fetch(`${webEnv().API_URL}/health`, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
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
    // App pages without any session cookie: off to /login. (Keep in step with APP_PREFIXES.)
    {
      source: "/groups/:path*",
      missing: [{ type: "cookie", key: "refresh_token" }],
    },
  ],
};
