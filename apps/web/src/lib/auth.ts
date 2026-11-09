import "server-only";
import type { Me } from "@trip/shared";
import { redirect } from "next/navigation";
import { cache } from "react";
import { api, type ApiResult } from "./api";
import { accessToken } from "./session";

type Options = Parameters<typeof api>[1];

// Calls the API as the logged-in user. No session, or one the API rejects (logged out elsewhere,
// account gone): off to /login. proxy.ts has already refreshed an expired access token by now.
// Other errors come back as values, for the page or form to show.
export async function apiAsUser<T>(path: string, options: Omit<NonNullable<Options>, "token"> = {}): Promise<ApiResult<T>> {
  const token = await accessToken();
  if (!token) redirect("/login");
  const res = await api<T>(path, { ...options, token });
  if (!res.ok && res.status === 401) redirect("/login");
  return res;
}

// The logged-in user, or a redirect to /login. Reads cookies, so call it inside a Suspense boundary.
// cache(): the layout and the page both ask, but it's one /me request per page load.
export const currentUser = cache(async (): Promise<Me> => {
  const me = await apiAsUser<Me>("/me");
  if (!me.ok) throw new Error(me.error.message ?? "Couldn't load your account");
  return me.data;
});
