"use server";

import type { GroupSummary } from "@trip/shared";
import { redirect } from "next/navigation";
import { apiAsUser } from "@/lib/auth";
import { accessToken, refreshToken } from "@/lib/session";

export type JoinState = { message?: string };

// Joins the group behind an invite link. Not logged in yet: log in first; the login then joins them
// and opens the group (see login/actions.ts). Already a member: harmless, it just opens the group.
export async function joinGroup(token: string): Promise<JoinState> {
  const invitePage = `/invite/${encodeURIComponent(token)}`; // this site's page for the link
  if (!(await accessToken()) && !(await refreshToken())) redirect(`/login?next=${encodeURIComponent(invitePage)}`);

  const res = await apiAsUser<GroupSummary>(`/invites/${encodeURIComponent(token)}/accept`, { method: "POST" });
  if (!res.ok) return { message: res.error.message ?? "Couldn't join the group. Try again." };
  redirect(`/groups/${res.data.id}`);
}
