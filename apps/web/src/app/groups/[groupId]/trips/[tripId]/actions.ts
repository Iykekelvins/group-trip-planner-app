"use server";

import {
  type Contribution,
  createBudgetItemSchema,
  createItineraryItemSchema,
  recordRefundSchema,
  recordSpendSchema,
  setPayBySchema,
  issuesByField,
  type TripStatus,
  updateParticipantsSchema,
  updateSplitSchema,
  updateTripSchema,
} from "@trip/shared";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiAsUser } from "@/lib/auth";
import { nairaInputToKobo } from "@/lib/naira-input";
import { among, refusal } from "@/lib/refusal";
import type {
  ActionResult,
  BudgetItemState,
  DetailsState,
  GoingState,
  ItineraryState,
  PayByState,
  PayState,
  RefundState,
  SpendState,
  SplitState,
} from "./states";
import { readTripFields, tripFieldsBody } from "../../trip-form-data";

// The API decides who may do what, and when. These actions pass its explanation back to show
// when it says no.

const tripPath = (groupId: string, tripId: string) =>
  `/groups/${encodeURIComponent(groupId)}/trips/${encodeURIComponent(tripId)}`;

// Moves the trip along its lifecycle (today, just cancelling: the calendar starts and ends trips). The shared
// state machine, enforced by the API, decides whether this person may.
export async function moveTrip(groupId: string, tripId: string, to: TripStatus): Promise<ActionResult> {
  const res = await apiAsUser(`${tripPath(groupId, tripId)}/status`, { method: "POST", body: { to } });
  if (!res.ok) return { message: res.error.message ?? "That didn't work. Try again." };
  refresh();
  return {};
}

// The organiser changes the name, where or when, until funding starts. On success the page
// re-renders with the new details, so there's nothing to return.
export async function updateDetails(groupId: string, tripId: string, _prev: DetailsState, form: FormData): Promise<DetailsState> {
  const values = readTripFields(form);
  const parsed = updateTripSchema.safeParse(tripFieldsBody(values));
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(tripPath(groupId, tripId), { method: "PUT", body: parsed.data });
  if (!res.ok) {
    return { values, ...refusal(res.error, "That didn't save. Try again.", among("title", "destination", "startsOn", "endsOn")) };
  }
  refresh();
  return {};
}

// Someone drops out or joins. The API allows it until funding starts, when
// everyone's share is frozen.
export async function updateGoing(groupId: string, tripId: string, _prev: GoingState, form: FormData): Promise<GoingState> {
  const values = form.getAll("participantIds").map(String);
  const parsed = updateParticipantsSchema.safeParse({ participantIds: values });
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/participants`, { method: "PUT", body: parsed.data });
  if (!res.ok) return { values, ...refusal(res.error, "That didn't save. Try again.", among("participantIds")) };
  refresh();
  return {};
}

// A line on the budget ("Flights", ₦180,000). The organiser's, until funding starts.
export async function addBudgetItem(groupId: string, tripId: string, prev: BudgetItemState, form: FormData): Promise<BudgetItemState> {
  const values = Object.fromEntries(["category", "label", "amount", "per"].map((k) => [k, String(form.get(k) ?? "")])) as Record<
    "category" | "label" | "amount" | "per",
    string
  >;
  const amount = nairaInputToKobo(values.amount);
  if ("error" in amount) return { values, issues: { amount: [amount.error] } };
  if (amount.kobo === null) return { values, issues: { amount: ["How much?"] } };

  const parsed = createBudgetItemSchema.safeParse({ category: values.category, label: values.label, amount: amount.kobo, per: values.per });
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/budget`, { method: "POST", body: parsed.data });
  if (!res.ok) return { values, ...refusal(res.error, "That line wasn't added. Try again.", among("label", "amount")) };
  refresh();
  // Keep the kind of cost and "each / whole group" for the next line.
  return { added: (prev.added ?? 0) + 1, values: { category: values.category, per: values.per } };
}

export async function removeBudgetItem(groupId: string, tripId: string, itemId: string): Promise<ActionResult> {
  const res = await apiAsUser(`${tripPath(groupId, tripId)}/budget/${encodeURIComponent(itemId)}`, { method: "DELETE" });
  if (!res.ok) return { message: res.error.message ?? "That line wasn't removed. Try again." };
  refresh();
  return {};
}

// Equal, or a typed amount per person (fields named "share:<userId>", in naira). A custom split
// that doesn't add up to the budget is still saved: the budget may change, and the plan shows the
// gap until it's fixed.
export async function updateSplit(groupId: string, tripId: string, _prev: SplitState, form: FormData): Promise<SplitState> {
  const type = String(form.get("type") ?? "equal");
  const amounts: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    if (key.startsWith("share:")) amounts[key.slice("share:".length)] = String(value);
  }
  const values = { type, amounts };

  let body: unknown = { type: "equal" };
  if (type === "custom") {
    const shares = [];
    const issues: Record<string, string[]> = {};
    for (const [userId, text] of Object.entries(amounts)) {
      const amount = nairaInputToKobo(text);
      if ("error" in amount) issues[userId] = [amount.error];
      else shares.push({ userId, amount: amount.kobo ?? 0 }); // blank: pays nothing
    }
    if (Object.keys(issues).length > 0) return { values, issues };
    body = { type: "custom", shares };
  }
  const parsed = updateSplitSchema.safeParse(body);
  if (!parsed.success) return { values, message: "Those amounts don't work. Check them and try again." };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/funding/split`, { method: "PUT", body: parsed.data });
  if (!res.ok) return { values, ...refusal(res.error, "The split wasn't saved. Try again.", (field) => field in amounts) };
  refresh();
  return {};
}

// The pay-by date: everyone's full share is due by then.
export async function setPayBy(groupId: string, tripId: string, _prev: PayByState, form: FormData): Promise<PayByState> {
  const value = String(form.get("payBy") ?? "");
  const parsed = setPayBySchema.safeParse({ payBy: value });
  if (!parsed.success) return { value, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/funding/pay-by`, { method: "PUT", body: parsed.data });
  if (!res.ok) return { value, ...refusal(res.error, "The date wasn't saved. Try again.", among("payBy")) };
  refresh();
  return {};
}

// Freezes everyone's share and moves the trip to funding. The API re-checks the whole plan in the
// same transaction; if something changed and it's no longer ready, the page refreshes to show why.
export async function startFunding(groupId: string, tripId: string): Promise<ActionResult> {
  const res = await apiAsUser(`${tripPath(groupId, tripId)}/funding/start`, { method: "POST" });
  refresh();
  if (!res.ok) return { message: res.error.message ?? "Funding didn't start. Try again." };
  return {};
}

// Starts a payment and sends the browser to the provider's checkout. Blank amount: the API picks
// the next instalment. `attemptKey` comes from the page render: the same tap retried (say the
// provider was unreachable) reuses the key, so the API resumes the same payment rather than making
// a second one. It's per amount, because one key must always mean one request.
export async function startPayment(groupId: string, tripId: string, attemptKey: string, _prev: PayState, form: FormData): Promise<PayState> {
  const values = { amount: String(form.get("amount") ?? "") };
  const typed = nairaInputToKobo(values.amount);
  if ("error" in typed) return { values, issues: { amount: [typed.error] } };
  const amount = typed.kobo ?? undefined;

  const res = await apiAsUser<Contribution>(`${tripPath(groupId, tripId)}/contributions`, {
    method: "POST",
    body: amount === undefined ? {} : { amount },
    headers: { "Idempotency-Key": `${attemptKey}-${amount ?? "next"}` },
  });
  if (!res.ok) {
    if (res.status === 409) refresh(); // e.g. already paid in full, or funding ended: show the page as it is now
    if (res.error.issues?.amount) return { values, issues: { amount: res.error.issues.amount } };
    return { values, message: res.error.message ?? "The payment didn't start. Try again." };
  }

  const { checkoutUrl, paymentId } = res.data;
  // A retry of a payment that already finished has nowhere to pay: show where it stands instead.
  if (!checkoutUrl || res.data.status !== "pending") redirect(`${tripPath(groupId, tripId)}/payments/${paymentId}`);
  if (!/^https?:\/\//.test(checkoutUrl)) return { values, message: "The payment provider sent an address we can't open." };
  redirect(checkoutUrl);
}

// The group owner records what the pot paid for. A spend is permanent (a mistake is put right with
// an adjustment, not an edit), and can't be more than the trip holds: the API checks that under the
// same lock incoming payments take.
export async function recordSpend(groupId: string, tripId: string, prev: SpendState, form: FormData): Promise<SpendState> {
  const values = {
    description: String(form.get("description") ?? ""),
    amount: String(form.get("amount") ?? ""),
  };
  const amount = nairaInputToKobo(values.amount);
  if ("error" in amount) return { values, issues: { amount: [amount.error] } };
  if (amount.kobo === null) return { values, issues: { amount: ["How much?"] } };

  const parsed = recordSpendSchema.safeParse({ description: values.description, amount: amount.kobo });
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/spending`, { method: "POST", body: parsed.data });
  if (!res.ok) return { values, ...refusal(res.error, "The spend wasn't recorded. Try again.", among("description", "amount")) };
  refresh();
  return { recorded: (prev.recorded ?? 0) + 1 };
}

// A line in the day-by-day plan. Blank optional fields are left out (an item without a time is
// "all day"). The API checks the day is during the trip and that this person may edit.
export async function addItineraryItem(groupId: string, tripId: string, prev: ItineraryState, form: FormData): Promise<ItineraryState> {
  const values = Object.fromEntries(["day", "time", "title", "location", "notes"].map((k) => [k, String(form.get(k) ?? "")])) as NonNullable<
    ItineraryState["values"]
  >;
  const parsed = createItineraryItemSchema.safeParse({
    day: values.day,
    time: values.time || undefined,
    title: values.title,
    location: values.location.trim() || undefined,
    // Browsers send a textarea's line breaks as \r\n; store plain \n.
    notes: values.notes.replace(/\r\n/g, "\n").trim() || undefined,
  });
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/itinerary`, { method: "POST", body: parsed.data });
  if (!res.ok) return { values, ...refusal(res.error, "That wasn't added. Try again.", among("day", "time", "title", "location", "notes")) };
  refresh();
  return { added: (prev.added ?? 0) + 1, values: { ...values, time: "", title: "", location: "", notes: "" } }; // keep the day
}

export async function removeItineraryItem(groupId: string, tripId: string, itemId: string): Promise<ActionResult> {
  const res = await apiAsUser(`${tripPath(groupId, tripId)}/itinerary/${encodeURIComponent(itemId)}`, { method: "DELETE" });
  if (!res.ok) return { message: res.error.message ?? "That wasn't removed. Try again." };
  refresh();
  return {};
}

// The group owner records money paid back to someone (sent by bank transfer, outside the app), so
// the ledger matches. Permanent, like a spend; never more than they put in or the trip holds.
export async function recordRefund(groupId: string, tripId: string, prev: RefundState, form: FormData): Promise<RefundState> {
  const values = {
    userId: String(form.get("userId") ?? ""),
    amount: String(form.get("amount") ?? ""),
    note: String(form.get("note") ?? ""),
  };
  const amount = nairaInputToKobo(values.amount);
  if ("error" in amount) return { values, issues: { amount: [amount.error] } };
  if (amount.kobo === null) return { values, issues: { amount: ["How much?"] } };

  const parsed = recordRefundSchema.safeParse({ userId: values.userId, amount: amount.kobo, note: values.note.trim() || undefined });
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/refunds`, { method: "POST", body: parsed.data });
  if (!res.ok) return { values, ...refusal(res.error, "The refund wasn't recorded. Try again.", among("userId", "amount", "note")) };
  refresh();
  return { recorded: (prev.recorded ?? 0) + 1 };
}
