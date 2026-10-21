"use server";

import {
  type Contribution,
  confirmTripSchema,
  createBudgetItemSchema,
  createItineraryItemSchema,
  recordRefundSchema,
  recordSpendSchema,
  createTripOptionSchema,
  issuesByField,
  type TripOption,
  type TripStatus,
  updateMilestonesSchema,
  updateParticipantsSchema,
  updateSplitSchema,
} from "@trip/shared";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { apiAsUser } from "@/lib/auth";
import { nairaInputToKobo } from "@/lib/naira-input";
import { percentInputToBps } from "@/lib/percent-input";
import { among, refusal } from "@/lib/refusal";
import type {
  ActionResult,
  AddOptionState,
  BudgetItemState,
  ConfirmState,
  DeadlineRow,
  DeadlinesState,
  GoingState,
  ItineraryState,
  PayState,
  RefundState,
  SpendState,
  SplitState,
} from "./states";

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
  if (!res.ok) return { values, ...refusal(res.error, "That wasn't added. Try again.", among("label", "startsOn", "endsOn")) };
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

// Moves the trip along its lifecycle (opening voting, started, finished, cancelled). The shared
// state machine, enforced by the API, decides whether this person may.
export async function moveTrip(groupId: string, tripId: string, to: TripStatus): Promise<ActionResult> {
  const res = await apiAsUser(`${tripPath(groupId, tripId)}/status`, { method: "POST", body: { to } });
  if (!res.ok) return { message: res.error.message ?? "That didn't work. Try again." };
  refresh();
  return {};
}

// The organiser locks in the final destination, dates and who's going. On success the page
// re-renders as a confirmed trip, so there's nothing to return.
export async function confirmTrip(groupId: string, tripId: string, _prev: ConfirmState, form: FormData): Promise<ConfirmState> {
  const values = {
    destination: String(form.get("destination") ?? ""),
    startsOn: String(form.get("startsOn") ?? ""),
    endsOn: String(form.get("endsOn") ?? ""),
    participantIds: form.getAll("participantIds").map(String), // one entry per ticked box
  };
  const parsed = confirmTripSchema.safeParse(values);
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/confirm`, { method: "POST", body: parsed.data });
  if (!res.ok) {
    return { values, ...refusal(res.error, "The trip wasn't confirmed. Try again.", among("destination", "startsOn", "endsOn", "participantIds")) };
  }
  refresh();
  return {};
}

// Someone drops out or joins after confirmation. The API allows it until funding starts, when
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
  const values = Object.fromEntries(["category", "label", "amount"].map((k) => [k, String(form.get(k) ?? "")])) as Record<
    "category" | "label" | "amount",
    string
  >;
  const amount = nairaInputToKobo(values.amount);
  if ("error" in amount) return { values, issues: { amount: [amount.error] } };
  if (amount.kobo === null) return { values, issues: { amount: ["How much?"] } };

  const parsed = createBudgetItemSchema.safeParse({ category: values.category, label: values.label, amount: amount.kobo });
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/budget`, { method: "POST", body: parsed.data });
  if (!res.ok) return { values, ...refusal(res.error, "That line wasn't added. Try again.", among("label", "amount")) };
  refresh();
  return { added: (prev.added ?? 0) + 1, values: { category: values.category } }; // keep the category for the next line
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

// The whole list of deadlines at once (the API checks it as one piece). Rows arrive as repeated
// fields, in order; blank rows are skipped, and the rest are sorted by date so they can be typed in
// any order. Percentages are running totals, typed like "40" or "33.33".
export async function updateMilestones(groupId: string, tripId: string, _prev: DeadlinesState, form: FormData): Promise<DeadlinesState> {
  const dueOns = form.getAll("dueOn").map(String);
  const percents = form.getAll("percent").map(String);
  const rows: DeadlineRow[] = form
    .getAll("label")
    .map(String)
    .map((label, i) => ({ label, dueOn: dueOns[i] ?? "", percent: percents[i] ?? "" }))
    .filter((r) => r.label.trim() || r.dueOn || r.percent.trim())
    .sort((a, b) => (a.dueOn || "9999").localeCompare(b.dueOn || "9999"));

  const issues: Record<string, string[]> = {};
  const milestones = rows.map((r, i) => {
    const bps = percentInputToBps(r.percent);
    if (bps === null || bps === 0 || bps > 10_000) issues[`milestones.${i}.cumulativeBps`] = ["A percentage from 1 to 100, like 40"];
    if (!r.dueOn) issues[`milestones.${i}.dueOn`] = ["Pick a date"];
    if (!r.label.trim()) issues[`milestones.${i}.label`] = ["What's it for?"];
    return { label: r.label, dueOn: r.dueOn, cumulativeBps: bps ?? 0 };
  });
  if (Object.keys(issues).length > 0) return { rows, issues };

  const parsed = updateMilestonesSchema.safeParse({ milestones });
  if (!parsed.success) return { rows, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/funding/milestones`, { method: "PUT", body: parsed.data });
  if (!res.ok) return { rows, ...refusal(res.error, "The deadlines weren't saved. Try again.", (field) => field.startsWith("milestones")) };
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
    milestoneId: String(form.get("milestoneId") ?? ""),
  };
  const amount = nairaInputToKobo(values.amount);
  if ("error" in amount) return { values, issues: { amount: [amount.error] } };
  if (amount.kobo === null) return { values, issues: { amount: ["How much?"] } };

  const parsed = recordSpendSchema.safeParse({
    description: values.description,
    amount: amount.kobo,
    milestoneId: values.milestoneId || undefined,
  });
  if (!parsed.success) return { values, issues: issuesByField(parsed.error.issues) };

  const res = await apiAsUser(`${tripPath(groupId, tripId)}/spending`, { method: "POST", body: parsed.data });
  if (!res.ok) return { values, ...refusal(res.error, "The spend wasn't recorded. Try again.", among("description", "amount", "milestoneId")) };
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
