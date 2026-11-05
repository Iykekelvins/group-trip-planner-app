"use server";

import { type CreatedInvite, createTripSchema, issuesByField, type TripDetail } from "@trip/shared";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiAsUser } from "@/lib/auth";
import { among, refusal } from "@/lib/refusal";
import type { CreateTripState, InviteState, MemberActionState } from "./states";
import { readTripFields, tripFieldsBody } from "./trip-form-data";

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

// A group organiser adds a trip the group has agreed on; they become its organiser.
export async function createTrip(groupId: string, _prev: CreateTripState, form: FormData): Promise<CreateTripState> {
  const values = readTripFields(form);
  const picked = form.getAll("participantIds").map(String); // one entry per ticked box
  const parsed = createTripSchema.safeParse({ ...tripFieldsBody(values), participantIds: picked });
  if (!parsed.success) return { values, picked, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser<TripDetail>(`${groupPath(groupId)}/trips`, { method: "POST", body: parsed.data });
  if (!res.ok) {
    const shown = among("title", "destination", "startsOn", "endsOn", "participantIds");
    return { values, picked, ...refusal(res.error, "The trip wasn't added. Try again.", shown) };
  }
  refresh();
  return { created: res.data.title };
}
