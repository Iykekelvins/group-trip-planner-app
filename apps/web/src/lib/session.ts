import "server-only";
import type { AuthTokens } from "@trip/shared";
import { cookies } from "next/headers";
import { ACCESS_COOKIE, REFRESH_COOKIE, writeSessionCookies } from "./session-cookies";

export async function saveSession(tokens: AuthTokens): Promise<void> {
  writeSessionCookies(await cookies(), tokens);
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
}

export async function accessToken(): Promise<string | undefined> {
  return (await cookies()).get(ACCESS_COOKIE)?.value;
}

export async function refreshToken(): Promise<string | undefined> {
  return (await cookies()).get(REFRESH_COOKIE)?.value;
}
