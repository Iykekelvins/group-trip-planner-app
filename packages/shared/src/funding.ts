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
