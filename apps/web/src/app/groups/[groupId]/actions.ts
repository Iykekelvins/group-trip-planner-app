"use server";

import type { CreatedInvite } from "@trip/shared";
import { apiAsUser } from "@/lib/auth";
import type { InviteState } from "./invite-state";

// A fresh invite link for the group. The API checks the caller is an organiser, and replaces any
// earlier link: the old one stops working the moment this one exists.
export async function createInvite(groupId: string): Promise<InviteState> {
  const res = await apiAsUser<CreatedInvite>(`/groups/${encodeURIComponent(groupId)}/invites`, { method: "POST" });
  if (!res.ok) return { message: res.error.message ?? "Couldn't create a link. Try again." };
  return { token: res.data.token, expiresAt: res.data.expiresAt };
}
