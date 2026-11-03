import { z } from "zod";
import type { Kobo } from "./money.js";

// Percentages are basis points: 1% = 100 bps, 100% = 10_000. Whole numbers, like kobo,
// so no decimals ever enter money calculations ("33.33%" is 3333).
export const FULL_BPS = 10_000;

export type Share = { userId: string; amount: Kobo };

function assertKobo(value: number, what: string): void {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${what} must be a whole, non-negative kobo amount`);
}

// Splits `total` among `userIds` as evenly as kobo allow. Shares differ by at most 1 kobo and
// always add up to exactly `total`: the leftover kobo (fewer than the number of people) go one
// each to the first people in the order given, so callers must pass a stable order.
//   25_000_000 among 3 → 8_333_334, 8_333_333, 8_333_333
export function splitEqually(total: Kobo, userIds: readonly string[]): Share[] {
  assertKobo(total, "Total");
  if (userIds.length === 0) throw new Error("Can't split among nobody");

  const base = Math.floor(total / userIds.length);
  const leftover = total - base * userIds.length;
  return userIds.map((userId, i) => ({ userId, amount: base + (i < leftover ? 1 : 0) }));
}

export type CustomSplitProblem = "sum_mismatch" | "invalid_amount" | "duplicate_person";

// A custom split is valid only if it adds up to the total exactly, to the kobo.
export function checkCustomSplit(total: Kobo, shares: readonly Share[]): CustomSplitProblem | null {
  if (shares.some((s) => !Number.isSafeInteger(s.amount) || s.amount < 0)) return "invalid_amount";
  if (new Set(shares.map((s) => s.userId)).size !== shares.length) return "duplicate_person";
  const sum = shares.reduce((acc, s) => acc + s.amount, 0);
  return sum === total ? null : "sum_mismatch";
}

export type Milestone = { id: string; dueOn: string; cumulativeBps: number };

export type MilestoneProblem =
  | "none_given"
  | "invalid_percentage"
  | "not_increasing"
  | "dates_not_in_order"
  | "last_not_full";

// Milestones are cumulative ("40% by 1 Nov, 100% by 1 Dec"): each later one has a later date and
// a higher percentage, and the last is 100%.
export function checkMilestones(milestones: readonly Milestone[]): MilestoneProblem | null {
  if (milestones.length === 0) return "none_given";
  for (let i = 0; i < milestones.length; i++) {
    const m = milestones[i]!;
    if (!Number.isInteger(m.cumulativeBps) || m.cumulativeBps <= 0 || m.cumulativeBps > FULL_BPS) {
      return "invalid_percentage";
    }
    const prev = milestones[i - 1];
    if (prev && m.cumulativeBps <= prev.cumulativeBps) return "not_increasing";
    if (prev && m.dueOn <= prev.dueOn) return "dates_not_in_order";
  }
  return milestones.at(-1)!.cumulativeBps === FULL_BPS ? null : "last_not_full";
}

export type ScheduleEntry = {
  milestoneId: string;
  dueOn: string;
  // How much this person should have paid in total by this date.
  cumulativeTarget: Kobo;
  // How much is due for this milestone alone (the step up from the previous target).
  instalment: Kobo;
};

// One person's payment schedule. Targets are cumulative and rounded DOWN, so an early milestone
// never asks for more than its percentage, and the last one is exactly the share. Instalments are
// differences between targets, so they always add up to the share: no kobo lost or invented.
//   share 8_333_334, milestones 40% / 100% → targets 3_333_333 / 8_333_334,
//                                            instalments 3_333_333 / 5_000_001
export function scheduleFor(share: Kobo, milestones: readonly Milestone[]): ScheduleEntry[] {
  assertKobo(share, "Share");
  const problem = checkMilestones(milestones);
  if (problem) throw new Error(`Invalid milestones: ${problem}`);

  let previous = 0;
  return milestones.map((m) => {
    // BigInt: share × bps can pass 2^53 for large shares (₦10bn × 10_000), where ordinary numbers
    // silently lose precision. BigInt division also rounds down, which is what we want.
    const cumulativeTarget = Number((BigInt(share) * BigInt(m.cumulativeBps)) / BigInt(FULL_BPS));
    const entry = { milestoneId: m.id, dueOn: m.dueOn, cumulativeTarget, instalment: cumulativeTarget - previous };
    previous = cumulativeTarget;
    return entry;
  });
}

// ---------- Inputs the organiser sets ----------

export const SPLIT_TYPES = ["equal", "custom"] as const;
export type SplitType = (typeof SPLIT_TYPES)[number];

export const updateSplitSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("equal") }),
  z.object({
    type: z.literal("custom"),
    shares: z
      .array(z.object({ userId: z.uuid(), amount: z.number().int("Use whole kobo").min(0) }))
      .min(1)
      .max(100),
  }),
]);
export type UpdateSplit = z.infer<typeof updateSplitSchema>;

const MILESTONE_PROBLEM_MESSAGES: Record<MilestoneProblem, string> = {
  none_given: "Add at least one milestone",
  invalid_percentage: "Percentages must be whole basis points between 1 and 10000",
  not_increasing: "Each milestone must ask for a higher total percentage than the one before",
  dates_not_in_order: "Each milestone must be due after the one before",
  last_not_full: "The last milestone must be 100%",
};

// The whole schedule at once, so it's always validated as one piece.
export const updateMilestonesSchema = z
  .object({
    milestones: z
      .array(
        z.object({
          label: z.string().trim().min(1).max(80),
          dueOn: z.iso.date(),
          cumulativeBps: z.number().int(),
        }),
      )
      .max(12),
  })
  .superRefine(({ milestones }, ctx) => {
    const problem = checkMilestones(milestones.map((m, i) => ({ ...m, id: String(i) })));
    if (problem) ctx.addIssue({ code: "custom", path: ["milestones"], message: MILESTONE_PROBLEM_MESSAGES[problem] });
  });
export type UpdateMilestones = z.infer<typeof updateMilestonesSchema>;

// ---------- The plan ----------

export type FundingProblem =
  | { code: "no_budget" }
  | { code: "no_participants" }
  // Custom amounts add up to more (positive) or less (negative) than the budget.
  | { code: "custom_split_mismatch"; difference: Kobo }
  // Custom amounts don't cover exactly the people going (someone joined or dropped out).
  | { code: "custom_split_outdated" }
  // The trip's dates aren't fixed yet: deadlines have to fall before the first day.
  | { code: "no_dates" }
  | { code: "no_milestones" }
  | { code: "milestone_in_past"; milestoneId: string }
  | { code: "milestone_after_trip_start"; milestoneId: string };

export type PlannedMilestone = Milestone & { label: string };

export type FundingPlan = {
  total: Kobo;
  splitType: SplitType;
  milestones: PlannedMilestone[];
  // Empty until the split can be worked out (budget, people and a valid split).
  shares: { userId: string; name: string; amount: Kobo; schedule: ScheduleEntry[] }[];
  // A custom split's amounts exactly as saved, even when they don't add up (so `shares` is empty):
  // the organiser needs to see them to fix them. Empty for an equal split, and once locked.
  customShares: Share[];
  // Everything that must be fixed before funding can start. Empty = ready.
  problems: FundingProblem[];
  // True once funding has started: shares are frozen and the plan can't change.
  locked: boolean;
};

export type FundingPlanInput = {
  total: Kobo;
  participants: readonly { userId: string; name: string }[];
  splitType: SplitType;
  customShares: readonly Share[];
  milestones: readonly PlannedMilestone[];
  tripStartsOn: string | null; // null: dates not fixed yet
  // The current date where the group lives ("2026-10-08"), passed in so this stays pure.
  today: string;
};

// Works out every share and schedule, and lists what blocks funding. Pure: same input, same plan.
export function planFunding(input: FundingPlanInput): FundingPlan {
  const problems: FundingProblem[] = [];
  if (input.total === 0) problems.push({ code: "no_budget" });
  if (input.participants.length === 0) problems.push({ code: "no_participants" });

  // Leftover kobo go to people in user-id order: stable, and doesn't favour anyone in particular.
  const people = [...input.participants].sort((a, b) => a.userId.localeCompare(b.userId));

  let amounts: Share[] | null = null;
  if (people.length > 0) {
    if (input.splitType === "equal") {
      amounts = splitEqually(input.total, people.map((p) => p.userId));
    } else {
      const going = new Set(people.map((p) => p.userId));
      const covered = new Set(input.customShares.map((s) => s.userId));
      const matches = going.size === covered.size && [...going].every((id) => covered.has(id));
      if (!matches) {
        problems.push({ code: "custom_split_outdated" });
      } else {
        const sum = input.customShares.reduce((acc, s) => acc + s.amount, 0);
        if (sum !== input.total) problems.push({ code: "custom_split_mismatch", difference: sum - input.total });
        else amounts = [...input.customShares];
      }
    }
  }

  const milestonesValid = input.milestones.length > 0 && checkMilestones(input.milestones) === null;
  if (input.tripStartsOn === null) problems.push({ code: "no_dates" });
  if (input.milestones.length === 0) problems.push({ code: "no_milestones" });
  for (const m of input.milestones) {
    if (m.dueOn < input.today) problems.push({ code: "milestone_in_past", milestoneId: m.id });
    if (input.tripStartsOn !== null && m.dueOn > input.tripStartsOn) problems.push({ code: "milestone_after_trip_start", milestoneId: m.id });
  }

  const names = new Map(people.map((p) => [p.userId, p.name]));
  const shares = (amounts ?? [])
    .map((s) => ({
      userId: s.userId,
      name: names.get(s.userId)!,
      amount: s.amount,
      schedule: milestonesValid ? scheduleFor(s.amount, input.milestones) : [],
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    total: input.total,
    splitType: input.splitType,
    milestones: [...input.milestones],
    shares,
    customShares: input.splitType === "custom" ? [...input.customShares] : [],
    problems,
    locked: false,
  };
}

// Today's date in a time zone, as "YYYY-MM-DD". Deadlines are calendar days where the group lives,
// so "due 1 Nov" doesn't slip a day because a server runs on UTC.
export function todayIn(timeZone: string, now: Date = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

// ---------- Progress ----------

export type MemberProgress = {
  share: Kobo;
  // Money paid in toward the share. Refunds don't reduce it: money given back (leftovers, an
  // overpayment) is never a reason to owe again.
  paid: Kobo;
  // Paid back to them by the group owner.
  refunded: Kobo;
  // Still owed toward the share (0 once fully paid).
  remaining: Kobo;
  // Paid beyond the share and not yet given back (bank transfers can overshoot); 0 normally.
  overpaid: Kobo;
  // The next milestone not yet met, and what it takes to meet it. Null once fully paid.
  nextDue: { milestoneId: string; dueOn: string; amount: Kobo } | null;
  // How far short of the latest PASSED milestone they are (0 if on track).
  overdue: Kobo;
  status: "paid" | "on_track" | "behind";
};

// Where one person stands. Payments count toward the earliest unmet milestone: with cumulative
// targets that falls out naturally, since "met" just means paid >= that milestone's target.
// A milestone is overdue from the day AFTER its due date.
export function memberProgress(share: Kobo, schedule: readonly ScheduleEntry[], paid: Kobo, today: string, refunded: Kobo = 0): MemberProgress {
  assertKobo(paid, "Paid");
  assertKobo(refunded, "Refunded");
  const remaining = Math.max(share - paid, 0);
  // A refund gives back any overpayment first.
  const overpaid = Math.max(paid - share - refunded, 0);

  const next = schedule.find((e) => e.cumulativeTarget > paid);
  const passed = schedule.filter((e) => e.dueOn < today);
  const latestPassedTarget = passed.at(-1)?.cumulativeTarget ?? 0;
  const overdue = Math.max(latestPassedTarget - paid, 0);

  return {
    share,
    paid,
    refunded,
    remaining,
    overpaid,
    nextDue: next ? { milestoneId: next.milestoneId, dueOn: next.dueOn, amount: next.cumulativeTarget - paid } : null,
    overdue,
    status: remaining === 0 ? "paid" : overdue > 0 ? "behind" : "on_track",
  };
}

export type TripProgress = {
  // The sum of everyone's frozen shares: the funding target.
  total: Kobo;
  members: (MemberProgress & { userId: string; name: string })[];
  milestones: {
    milestoneId: string;
    label: string;
    dueOn: string;
    // Everyone's cumulative targets for this milestone, added up.
    target: Kobo;
    // Counted per person, capped at their own target: one person's overpayment never hides
    // another's shortfall.
    paidTowards: Kobo;
    met: boolean;
  }[];
  // Every person has paid their full share (not just "the pot reached the total").
  fullyFunded: boolean;
};

// The group's view of a trip in funding: each person, and each milestone. Pure.
export function tripProgress(input: {
  shares: readonly { userId: string; name: string; amount: Kobo }[];
  milestones: readonly PlannedMilestone[];
  // Money paid in per person (refunds not taken off), and money paid back to them.
  paidByUser: ReadonlyMap<string, Kobo>;
  refundedByUser?: ReadonlyMap<string, Kobo>;
  today: string;
}): TripProgress {
  const people = input.shares.map((s) => {
    const schedule = scheduleFor(s.amount, input.milestones);
    const paid = input.paidByUser.get(s.userId) ?? 0;
    const refunded = input.refundedByUser?.get(s.userId) ?? 0;
    return { ...s, schedule, paid, progress: memberProgress(s.amount, schedule, paid, input.today, refunded) };
  });

  const milestones = input.milestones.map((m, i) => {
    const target = people.reduce((sum, p) => sum + p.schedule[i]!.cumulativeTarget, 0);
    const paidTowards = people.reduce((sum, p) => sum + Math.min(p.paid, p.schedule[i]!.cumulativeTarget), 0);
    return { milestoneId: m.id, label: m.label, dueOn: m.dueOn, target, paidTowards, met: paidTowards === target };
  });

  return {
    total: people.reduce((sum, p) => sum + p.amount, 0),
    members: people
      .map((p) => ({ userId: p.userId, name: p.name, ...p.progress }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    milestones,
    fullyFunded: people.every((p) => p.progress.remaining === 0),
  };
}

// What the trip page shows once funding has started.
export type FundingProgress = TripProgress & {
  // The money itself, from the ledger: what came in, the provider's cut, what the group owner has
  // spent on the trip, what's been paid back to members, and what the pot holds now.
  pot: { received: Kobo; fees: Kobo; spent: Kobo; refunded: Kobo; held: Kobo };
};
