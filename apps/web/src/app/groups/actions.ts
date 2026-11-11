"use server";

import { createGroupSchema, type GroupSummary, issuesByField, organiserInterestSchema } from "@trip/shared";
import { refresh } from "next/cache";
import { apiAsUser } from "@/lib/auth";
import { among, refusal } from "@/lib/refusal";
import type { CreateGroupState } from "./create-group-state";
import type { OrganiserInterestState } from "./organiser-interest-state";

// "I'd like to organise trips": puts you on the list the app owner follows up on. Nothing is sent.
export async function askToOrganise(_prev: OrganiserInterestState, form: FormData): Promise<OrganiserInterestState> {
  const tripKind = String(form.get("tripKind") ?? "");
  const parsed = organiserInterestSchema.safeParse({ tripKind });
  if (!parsed.success) return { tripKind, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser("/me/organiser-interest", { method: "POST", body: parsed.data });
  if (!res.ok) return { tripKind, ...refusal(res.error, "That didn't go through. Try again.", among("tripKind")) };
  return { saved: true };
}

// Creates a group with you as its organiser, then refreshes the page so it appears in your list.
// The shared schema runs here first; the API checks again (it never trusts the web app).
export async function createGroup(_prev: CreateGroupState, form: FormData): Promise<CreateGroupState> {
  const name = String(form.get("name") ?? "");
  const parsed = createGroupSchema.safeParse({ name });
  if (!parsed.success) return { name, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser<GroupSummary>("/groups", { method: "POST", body: parsed.data });
  if (!res.ok) return { name, ...refusal(res.error, "The group wasn't created. Try again.", among("name")) };

  refresh();
  return { created: res.data.name };
}
