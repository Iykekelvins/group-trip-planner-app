import { describe, expect, it } from "vitest";
import { availableTransitions, checkTransition, type TripActor } from "./trip-lifecycle.js";
import { TRIP_STATUSES } from "./trips.js";

const ACTORS: TripActor[] = ["organiser", "member", "system"];

// The expected rules, written out by hand as "from>to:actor", independently of TRIP_TRANSITIONS.
// If the table in the code changes, this list must be changed on purpose too.
const ALLOWED = new Set([
  "idea>voting:organiser",
  "idea>confirmed:organiser",
  "voting>confirmed:organiser",
  "confirmed>funding:organiser",
  "funding>funded:system",
  "funded>ongoing:system",
  "funded>ongoing:organiser",
  "ongoing>completed:system",
  "ongoing>completed:organiser",
  "idea>cancelled:organiser",
  "voting>cancelled:organiser",
  "confirmed>cancelled:organiser",
  "funding>cancelled:organiser",
  "funded>cancelled:organiser",
]);

// Every (from, to, actor) combination: 8 × 8 × 3 = 192 cases.
const allCases = TRIP_STATUSES.flatMap((from) =>
  TRIP_STATUSES.flatMap((to) => ACTORS.map((actor) => ({ from, to, actor }))),
);

describe("checkTransition", () => {
  it.each(allCases)("$from → $to by $actor", ({ from, to, actor }) => {
    const result = checkTransition(from, to, actor);
    if (ALLOWED.has(`${from}>${to}:${actor}`)) {
      expect(result).toEqual({ ok: true });
    } else {
      expect(result.ok).toBe(false);
    }
  });

  it("separates 'no such step' from 'not your step to take'", () => {
    expect(checkTransition("completed", "voting", "organiser")).toEqual({ ok: false, reason: "invalid_transition" });
    expect(checkTransition("voting", "confirmed", "member")).toEqual({ ok: false, reason: "forbidden" });
    expect(checkTransition("funding", "funded", "organiser")).toEqual({ ok: false, reason: "forbidden" });
  });

  it("never lets a member change a trip's status", () => {
    for (const from of TRIP_STATUSES) {
      expect(availableTransitions(from, "member")).toEqual([]);
    }
  });

  it("has no way out of completed or cancelled", () => {
    for (const actor of ACTORS) {
      expect(availableTransitions("completed", actor)).toEqual([]);
      expect(availableTransitions("cancelled", actor)).toEqual([]);
    }
  });

  it("can't cancel a trip that's under way", () => {
    expect(checkTransition("ongoing", "cancelled", "organiser")).toEqual({ ok: false, reason: "invalid_transition" });
  });
});

describe("availableTransitions", () => {
  it("lists what the organiser can do next", () => {
    expect(availableTransitions("idea", "organiser")).toEqual(["voting", "confirmed", "cancelled"]);
    expect(availableTransitions("funding", "organiser")).toEqual(["cancelled"]);
    expect(availableTransitions("funding", "system")).toEqual(["funded"]);
  });
});
