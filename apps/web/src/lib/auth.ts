import "server-only";
import type { AuthUser } from "@trip/shared";
import { redirect } from "next/navigation";
import { api } from "./api";
import { accessToken } from "./session";

// The logged-in user, or a redirect to /login. App pages call this (inside a Suspense boundary,
// since it reads cookies); proxy.ts has already refreshed an expired access token by then.
export async function currentUser(): Promise<AuthUser> {
  const token = await accessToken();
  if (!token) redirect("/login");
  const me = await api<AuthUser>("/me", { token });
  if (!me.ok) redirect("/login");
  return me.data;
}
