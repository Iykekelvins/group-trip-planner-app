"use server";

import { redirect } from "next/navigation";
import { api } from "./api";
import { clearSession, refreshToken } from "./session";

// Revokes the refresh token on the API (so a copied cookie stops working too), then forgets both.
export async function signOut(): Promise<void> {
  const token = await refreshToken();
  if (token) await api("/auth/logout", { method: "POST", body: { refreshToken: token } });
  await clearSession();
  redirect("/login");
}
