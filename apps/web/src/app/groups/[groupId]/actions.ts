"use server";

import type { CreatedInvite } from "@trip/shared";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiAsUser } from "@/lib/auth";
import type { InviteState, MemberActionState } from "./states";

// Every rule (organisers only, nobody leaves while money ties them to a trip, a group keeps at
// least one organiser…) is enforced by the API. These actions pass its explanation back to show.
const groupPath = (groupId: string) => `/groups/${encodeURIComponent(groupId)}`;

// The invite panel: "create" makes a fresh link (replacing any earlier one: it stops working the
// moment the new one exists); "off" switches the current link off without making another.
export async function inviteAction(groupId: string, _prev: InviteState, form: FormData): Promise<InviteState> {
  if (form.get("intent") === "off") {
    const res = await apiAsUser(`${groupPath(groupId)}/invites`, { method: "DELETE" });
    if (!res.ok) return { message: res.error.message ?? "Couldn't turn the link off. Try again." };
    return { turnedOff: true };
  }
  const res = await apiAsUser<CreatedInvite>(`${groupPath(groupId)}/invites`, { method: "POST" });
  if (!res.ok) return { message: res.error.message ?? "Couldn't create a link. Try again." };
  return { token: res.data.token, expiresAt: res.data.expiresAt };
}

// An organiser acting on another member: make them an organiser too, or remove them.
export async function memberAction(
  groupId: string,
  userId: string,
  _prev: MemberActionState,
  form: FormData,
): Promise<MemberActionState> {
  const member = `${groupPath(groupId)}/members/${encodeURIComponent(userId)}`;
  const res =
    form.get("intent") === "remove"
      ? await apiAsUser(member, { method: "DELETE" })
      : await apiAsUser(`${member}/admin`, { method: "POST" });
  if (!res.ok) return { message: res.error.message ?? "That didn't work. Try again." };
  refresh();
  return {};
}

// Leaving: back to your groups. (The last member leaving deletes the group, unless it ever took
// money; the API says so if it refuses.)
export async function leaveGroup(groupId: string): Promise<MemberActionState> {
  const res = await apiAsUser(`${groupPath(groupId)}/members/me`, { method: "DELETE" });
  if (!res.ok) return { message: res.error.message ?? "Couldn't leave the group. Try again." };
  redirect("/groups");
}
