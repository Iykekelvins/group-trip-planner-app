"use server";

import { createTripOptionSchema, issuesByField, type TripOption, type TripStatus } from "@trip/shared";
import { refresh } from "next/cache";
import { apiAsUser } from "@/lib/auth";
import type { ActionResult, AddOptionState } from "./states";

// The API decides who may do what (any member suggests and votes; the organiser opens voting)
// and when (options only before confirmation, votes only while voting is open). These actions
// pass its explanation back to show when it says no.
const tripPath = (groupId: string, tripId: string) =>
  `/groups/${encodeURIComponent(groupId)}/trips/${encodeURIComponent(tripId)}`;

// A destination ("Zanzibar") or a date range to vote on.
export async function addOption(
  groupId: string,
  tripId: string,
  kind: "destination" | "dates",
  prev: AddOptionState,
  form: FormData,
): Promise<AddOptionState> {
  const values = Object.fromEntries(["label", "startsOn", "endsOn"].map((k) => [k, String(form.get(k) ?? "")]));
  const input =
    kind === "destination"
      ? { kind, label: values.label }
      : { kind, startsOn: values.startsOn, endsOn: values.endsOn };
  const parsed = createTripOptionSchema.safeParse(input);
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser<TripOption>(`${tripPath(groupId, tripId)}/options`, { method: "POST", body: parsed.data });
  if (!res.ok) return { values, message: res.error.message, issues: res.error.issues };
  refresh();
  return { added: (prev.added ?? 0) + 1 };
}

// For, or taking it back. Both are safe to repeat.
export async function vote(groupId: string, tripId: string, optionId: string, inFavour: boolean): Promise<ActionResult> {
  const res = await apiAsUser(`${tripPath(groupId, tripId)}/options/${encodeURIComponent(optionId)}/vote`, {
    method: inFavour ? "PUT" : "DELETE",
  });
  if (!res.ok) return { message: res.error.message ?? "Your vote didn't go through. Try again." };
  refresh();
  return {};
}

// Moves the trip along its lifecycle (here: opening voting). The shared state machine, enforced
// by the API, decides whether this person may.
export async function moveTrip(groupId: string, tripId: string, to: TripStatus): Promise<ActionResult> {
  const res = await apiAsUser(`${tripPath(groupId, tripId)}/status`, { method: "POST", body: { to } });
  if (!res.ok) return { message: res.error.message ?? "That didn't work. Try again." };
  refresh();
  return {};
}
