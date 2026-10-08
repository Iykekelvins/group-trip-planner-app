import type { TripStatus } from "./trips.js";

// Who is asking, relative to the trip. "system" is the app itself: webhooks (money arrived)
// and scheduled jobs (start/end dates), added in later phases.
export type TripActor = "organiser" | "member" | "system";

type Transition = { from: readonly TripStatus[]; to: TripStatus; by: readonly TripActor[] };

// The whole lifecycle as data. Anything not listed here is impossible.
//   idea → voting → confirmed → funding → funded → ongoing → completed
//   idea → confirmed (skip voting when it's already decided)
//   cancelled from anything before the trip starts
export const TRIP_TRANSITIONS: readonly Transition[] = [
  { from: ["idea"], to: "voting", by: ["organiser"] },
  { from: ["idea", "voting"], to: "confirmed", by: ["organiser"] },
  { from: ["confirmed"], to: "funding", by: ["organiser"] },
  // Only the app decides a trip is funded: it's a fact about money received, not a choice.
  { from: ["funding"], to: "funded", by: ["system"] },
  // Normally the start/end date passing (system); the organiser can also mark it by hand.
  { from: ["funded"], to: "ongoing", by: ["system", "organiser"] },
  { from: ["ongoing"], to: "completed", by: ["system", "organiser"] },
  // Once a trip is under way, it can't be cancelled: the money's been spent.
  { from: ["idea", "voting", "confirmed", "funding", "funded"], to: "cancelled", by: ["organiser"] },
];

export type TransitionCheck = { ok: true } | { ok: false; reason: "invalid_transition" | "forbidden" };

export function checkTransition(from: TripStatus, to: TripStatus, actor: TripActor): TransitionCheck {
  const transition = TRIP_TRANSITIONS.find((t) => t.to === to && t.from.includes(from));
  if (!transition) return { ok: false, reason: "invalid_transition" };
  if (!transition.by.includes(actor)) return { ok: false, reason: "forbidden" };
  return { ok: true };
}

// The statuses this actor could move the trip to now: what the web app shows as buttons.
export function availableTransitions(from: TripStatus, actor: TripActor): TripStatus[] {
  return TRIP_TRANSITIONS.filter((t) => t.from.includes(from) && t.by.includes(actor)).map((t) => t.to);
}
