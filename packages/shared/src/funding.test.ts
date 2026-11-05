import { describe, expect, it } from "vitest";
import {
  checkCustomSplit,
  checkMilestones,
  FULL_BPS,
  memberProgress,
  type FundingPlanInput,
  type Milestone,
  planFunding,
  scheduleFor,
  splitEqually,
  tripProgress,
  todayIn,
} from "./funding.js";

const people = (n: number) => Array.from({ length: n }, (_, i) => `user-${i + 1}`);
const amounts = (shares: { amount: number }[]) => shares.map((s) => s.amount);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

// A small deterministic random generator, so these "many cases" tests run the same every time.
function seeded(seed: number) {
  let state = seed;
  return (max: number) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state % max;
  };
}

describe("splitEqually", () => {
  it("gives the leftover kobo one each to the first people", () => {
    // ₦250,000 among 3
    expect(amounts(splitEqually(25_000_000, people(3)))).toEqual([8_333_334, 8_333_333, 8_333_333]);
    // ₦100,000.02 among 3: two leftover kobo
    expect(amounts(splitEqually(10_000_002, people(3)))).toEqual([3_333_334, 3_333_334, 3_333_334]);
    expect(amounts(splitEqually(10_000_001, people(3)))).toEqual([3_333_334, 3_333_334, 3_333_333]);
  });

  it("handles edge cases", () => {
    expect(amounts(splitEqually(500, people(1)))).toEqual([500]);
    expect(amounts(splitEqually(0, people(3)))).toEqual([0, 0, 0]);
    expect(amounts(splitEqually(2, people(3)))).toEqual([1, 1, 0]);
  });

  it("keeps people in the order given", () => {
    expect(splitEqually(10, ["b", "a"]).map((s) => s.userId)).toEqual(["b", "a"]);
  });

  it("always adds up exactly, with shares at most 1 kobo apart (5,000 random cases)", () => {
    const random = seeded(42);
    for (let i = 0; i < 5_000; i++) {
      const total = random(1_000_000_000_000); // up to ₦10bn
      const n = 1 + random(50);
      const shares = amounts(splitEqually(total, people(n)));
      expect(sum(shares)).toBe(total);
      expect(Math.max(...shares) - Math.min(...shares)).toBeLessThanOrEqual(1);
    }
  });

  it("refuses nonsense", () => {
    expect(() => splitEqually(100, [])).toThrow();
    expect(() => splitEqually(10.5, people(2))).toThrow();
    expect(() => splitEqually(-100, people(2))).toThrow();
  });
});

describe("checkCustomSplit", () => {
  const shares = (...values: number[]) => values.map((amount, i) => ({ userId: `user-${i}`, amount }));

  it("accepts a split that adds up exactly", () => {
    expect(checkCustomSplit(25_000_000, shares(10_000_000, 10_000_000, 5_000_000))).toBeNull();
  });

  it("rejects being off by even a kobo", () => {
    expect(checkCustomSplit(25_000_000, shares(10_000_000, 10_000_000, 4_999_999))).toBe("sum_mismatch");
    expect(checkCustomSplit(25_000_000, shares(10_000_000, 10_000_000, 5_000_001))).toBe("sum_mismatch");
  });

  it("rejects bad amounts and the same person twice", () => {
    expect(checkCustomSplit(100, shares(150, -50))).toBe("invalid_amount");
    expect(checkCustomSplit(100, shares(99.5, 0.5))).toBe("invalid_amount");
    expect(checkCustomSplit(100, [{ userId: "a", amount: 50 }, { userId: "a", amount: 50 }])).toBe("duplicate_person");
  });
});

const ms = (...entries: [string, number][]): Milestone[] =>
  entries.map(([dueOn, cumulativeBps], i) => ({ id: `m${i + 1}`, dueOn, cumulativeBps }));

describe("checkMilestones", () => {
  it("accepts increasing percentages on increasing dates, ending at 100%", () => {
    expect(checkMilestones(ms(["2026-11-01", 4000], ["2026-12-01", FULL_BPS]))).toBeNull();
    expect(checkMilestones(ms(["2026-12-01", FULL_BPS]))).toBeNull();
  });

  it("names what's wrong", () => {
    expect(checkMilestones([])).toBe("none_given");
    expect(checkMilestones(ms(["2026-11-01", 4000]))).toBe("last_not_full");
    expect(checkMilestones(ms(["2026-11-01", 6000], ["2026-12-01", 4000], ["2027-01-01", FULL_BPS]))).toBe("not_increasing");
    expect(checkMilestones(ms(["2026-11-01", 4000], ["2026-11-01", FULL_BPS]))).toBe("dates_not_in_order");
    expect(checkMilestones(ms(["2026-12-01", 4000], ["2026-11-01", FULL_BPS]))).toBe("dates_not_in_order");
    expect(checkMilestones(ms(["2026-11-01", 0], ["2026-12-01", FULL_BPS]))).toBe("invalid_percentage");
    expect(checkMilestones(ms(["2026-11-01", 40.5], ["2026-12-01", FULL_BPS]))).toBe("invalid_percentage");
    expect(checkMilestones(ms(["2026-11-01", 12_000]))).toBe("invalid_percentage");
  });
});

describe("scheduleFor", () => {
  it("rounds targets down and puts the difference in later instalments", () => {
    const schedule = scheduleFor(8_333_334, ms(["2026-11-01", 4000], ["2026-12-01", FULL_BPS]));
    expect(schedule).toEqual([
      { milestoneId: "m1", dueOn: "2026-11-01", cumulativeTarget: 3_333_333, instalment: 3_333_333 },
      { milestoneId: "m2", dueOn: "2026-12-01", cumulativeTarget: 8_333_334, instalment: 5_000_001 },
    ]);
  });

  it("asks for everything at once with a single 100% milestone", () => {
    expect(scheduleFor(500, ms(["2026-12-01", FULL_BPS]))).toEqual([
      { milestoneId: "m1", dueOn: "2026-12-01", cumulativeTarget: 500, instalment: 500 },
    ]);
  });

  it("stays exact for huge shares, where plain floating-point maths is off by a kobo", () => {
    // Found by searching: here Math.floor(share * 7738 / 10_000) gives ...213, one kobo too many,
    // because share × bps (≈ 4×10^18) is past the range where JS numbers are exact (≈ 9×10^15).
    // Unrealistic for a trip (₦5tn), but the function must be right for every valid input.
    const share = 516_083_559_763_780;
    const [first, last] = scheduleFor(share, ms(["2026-11-01", 7738], ["2026-12-01", FULL_BPS]));
    expect(first!.cumulativeTarget).toBe(399_345_458_545_212);
    expect(last!.cumulativeTarget).toBe(share);
  });

  it("always: final target = share, instalments add up to it, none negative (5,000 random cases)", () => {
    const random = seeded(7);
    for (let i = 0; i < 5_000; i++) {
      const share = random(1_000_000_000_000);
      // 1 to 4 milestones with random increasing percentages ending at 100%.
      const cuts = [...new Set(Array.from({ length: random(4) }, () => 1 + random(FULL_BPS - 1)))].sort((a, b) => a - b);
      const percentages = [...cuts, FULL_BPS];
      const milestones = ms(...percentages.map((bps, j): [string, number] => [`2027-01-${String(j + 10)}`, bps]));

      const schedule = scheduleFor(share, milestones);
      expect(schedule.at(-1)!.cumulativeTarget).toBe(share);
      expect(sum(schedule.map((e) => e.instalment))).toBe(share);
      expect(schedule.every((e) => e.instalment >= 0)).toBe(true);
    }
  });

  it("refuses invalid milestones", () => {
    expect(() => scheduleFor(100, ms(["2026-11-01", 4000]))).toThrow("last_not_full");
  });
});

describe("planFunding", () => {
  // Ids chosen so user-id order (who gets leftover kobo) differs from name order (how shares are listed).
  const ada = { userId: "b-ada", name: "Ada" };
  const bola = { userId: "a-bola", name: "Bola" };
  const chidi = { userId: "c-chidi", name: "Chidi" };

  const base: FundingPlanInput = {
    shared: 25_000_000,
    each: 0,
    participants: [ada, bola, chidi],
    splitType: "equal",
    customShares: [],
    milestones: [
      { id: "m1", label: "Villa deposit", dueOn: "2026-11-01", cumulativeBps: 4000 },
      { id: "m2", label: "Balance", dueOn: "2026-12-01", cumulativeBps: FULL_BPS },
    ],
    tripStartsOn: "2026-12-20",
    today: "2026-10-08",
  };

  it("plans an equal split with schedules, ready to fund", () => {
    const plan = planFunding(base);
    expect(plan.problems).toEqual([]);
    // Listed by name; the leftover kobo went to Bola (first by user id).
    expect(plan.shares.map((s) => [s.name, s.amount])).toEqual([
      ["Ada", 8_333_333],
      ["Bola", 8_333_334],
      ["Chidi", 8_333_333],
    ]);
    expect(plan.shares[1]!.schedule.map((e) => e.instalment)).toEqual([3_333_333, 5_000_001]);
  });

  it("adds each-person costs in full on top of an equal part of the shared ones", () => {
    // Villa ₦250,000 shared by 3, flights ₦180,000 each.
    const plan = planFunding({ ...base, each: 18_000_000 });
    expect(plan.total).toBe(25_000_000 + 3 * 18_000_000);
    expect(plan.shares.map((s) => [s.name, s.amount])).toEqual([
      ["Ada", 26_333_333],
      ["Bola", 26_333_334],
      ["Chidi", 26_333_333],
    ]);
    // Only each-person costs: still a budget.
    expect(planFunding({ ...base, shared: 0, each: 100 }).problems).toEqual([]);
  });

  it("uses custom amounts when they add up", () => {
    const plan = planFunding({
      ...base,
      splitType: "custom",
      customShares: [
        { userId: ada.userId, amount: 15_000_000 },
        { userId: bola.userId, amount: 5_000_000 },
        { userId: chidi.userId, amount: 5_000_000 },
      ],
    });
    expect(plan.problems).toEqual([]);
    expect(plan.shares.map((s) => s.amount)).toEqual([15_000_000, 5_000_000, 5_000_000]);
  });

  it("reports by how much a custom split is off", () => {
    const plan = planFunding({
      ...base,
      splitType: "custom",
      customShares: [
        { userId: ada.userId, amount: 10_000_000 },
        { userId: bola.userId, amount: 10_000_000 },
        { userId: chidi.userId, amount: 4_999_500 },
      ],
    });
    expect(plan.problems).toEqual([{ code: "custom_split_mismatch", difference: -500 }]);
    expect(plan.shares).toEqual([]);
    // ...but still hands back what was saved, so it can be shown and fixed.
    expect(plan.customShares.map((s) => s.amount)).toEqual([10_000_000, 10_000_000, 4_999_500]);
  });

  it("returns no custom amounts for an equal split", () => {
    expect(planFunding({ ...base, customShares: [{ userId: ada.userId, amount: 1 }] }).customShares).toEqual([]);
  });

  it("notices when the people going no longer match the custom split", () => {
    const plan = planFunding({
      ...base,
      participants: [ada, bola],
      splitType: "custom",
      customShares: [
        { userId: ada.userId, amount: 12_500_000 },
        { userId: chidi.userId, amount: 12_500_000 },
      ],
    });
    expect(plan.problems).toEqual([{ code: "custom_split_outdated" }]);
  });

  it("needs a budget, people and a pay-by date", () => {
    const plan = planFunding({ ...base, shared: 0, participants: [], milestones: [] });
    expect(plan.problems.map((p) => p.code)).toEqual(["no_budget", "no_participants", "no_pay_by"]);
    expect(plan.payBy).toBeNull();
  });

  it("needs the trip's dates", () => {
    const plan = planFunding({ ...base, tripStartsOn: null });
    expect(plan.problems).toEqual([{ code: "no_dates" }]);
    // Shares are still worked out: only starting funding waits for the dates.
    expect(plan.shares.length).toBeGreaterThan(0);
  });

  it("wants the pay-by date between today and the trip's start", () => {
    const payBy = (dueOn: string) => [{ id: "m1", label: "Pay by", dueOn, cumulativeBps: FULL_BPS }];
    expect(planFunding({ ...base, milestones: payBy("2026-10-07") }).problems).toEqual([{ code: "pay_by_passed" }]);
    expect(planFunding({ ...base, milestones: payBy("2026-12-21") }).problems).toEqual([{ code: "pay_by_after_trip_start" }]);
    // Due today, or on the day the trip starts, is fine.
    expect(planFunding({ ...base, milestones: payBy("2026-10-08") }).problems).toEqual([]);
    expect(planFunding({ ...base, milestones: payBy("2026-12-20") })).toMatchObject({ problems: [], payBy: "2026-12-20" });
  });

  it("still shows shares when only the pay-by date needs fixing", () => {
    const plan = planFunding({ ...base, milestones: [] });
    expect(plan.shares).toHaveLength(3);
    expect(plan.shares.every((s) => s.schedule.length === 0)).toBe(true);
  });
});

describe("todayIn", () => {
  it("gives the calendar date in the group's time zone, not the server's", () => {
    // 23:30 UTC on 31 Oct is already 1 Nov in Lagos (UTC+1).
    const lateOctoberUtc = new Date("2026-10-31T23:30:00Z");
    expect(todayIn("Africa/Lagos", lateOctoberUtc)).toBe("2026-11-01");
    expect(todayIn("UTC", lateOctoberUtc)).toBe("2026-10-31");
  });
});

describe("memberProgress", () => {
  // Bola's share 8,333,334: 40% (3,333,333) by 1 Nov, the rest by 1 Dec.
  const schedule = scheduleFor(8_333_334, ms(["2026-11-01", 4000], ["2026-12-01", FULL_BPS]));
  const progress = (paid: number, today: string) => memberProgress(8_333_334, schedule, paid, today);

  it("starts on track with the first milestone next", () => {
    expect(progress(0, "2026-10-08")).toEqual({
      share: 8_333_334,
      paid: 0,
      refunded: 0,
      remaining: 8_333_334,
      overpaid: 0,
      nextDue: { milestoneId: "m1", dueOn: "2026-11-01", amount: 3_333_333 },
      overdue: 0,
      status: "on_track",
    });
  });

  it("counts any amount toward the earliest unmet milestone", () => {
    // ₦20,000 paid: 1,333,333 still needed for milestone 1.
    expect(progress(2_000_000, "2026-10-08").nextDue).toEqual({ milestoneId: "m1", dueOn: "2026-11-01", amount: 1_333_333 });
    // Milestone 1 met exactly: milestone 2 is next, for the rest.
    expect(progress(3_333_333, "2026-10-08").nextDue).toEqual({ milestoneId: "m2", dueOn: "2026-12-01", amount: 5_000_001 });
  });

  it("is behind once a due date has passed without the target met", () => {
    // Due ON 1 Nov: not overdue that day, overdue the day after.
    expect(progress(1_000_000, "2026-11-01").status).toBe("on_track");
    const late = progress(1_000_000, "2026-11-02");
    expect(late.status).toBe("behind");
    expect(late.overdue).toBe(2_333_333);
  });

  it("isn't behind after catching up, even late", () => {
    expect(progress(3_333_333, "2026-11-20").status).toBe("on_track");
  });

  it("is paid once the share is covered, and shows any overpayment", () => {
    expect(progress(8_333_334, "2026-11-20")).toMatchObject({ status: "paid", remaining: 0, nextDue: null });
    expect(progress(8_500_000, "2026-11-20")).toMatchObject({ status: "paid", overpaid: 166_666 });
  });

  it("never owes again after a refund: it gives back an overpayment first, then leftovers", () => {
    // Overpaid by 166,666, and exactly that was given back: square.
    expect(memberProgress(8_333_334, schedule, 8_500_000, "2026-11-20", 166_666)).toMatchObject({
      status: "paid",
      paid: 8_500_000,
      refunded: 166_666,
      remaining: 0,
      overpaid: 0,
    });
    // Leftovers after the trip: still paid in full, nothing next.
    expect(memberProgress(8_333_334, schedule, 8_333_334, "2026-12-30", 1_000_000)).toMatchObject({
      status: "paid",
      remaining: 0,
      overpaid: 0,
      nextDue: null,
    });
  });
});

describe("tripProgress", () => {
  const milestones = [
    { id: "m1", label: "Deposit", dueOn: "2026-11-01", cumulativeBps: 4000 },
    { id: "m2", label: "Balance", dueOn: "2026-12-01", cumulativeBps: FULL_BPS },
  ];
  const shares = [
    { userId: "ada", name: "Ada", amount: 10_000_000 },
    { userId: "bola", name: "Bola", amount: 10_000_000 },
  ];
  const progress = (paid: Record<string, number>, today = "2026-10-08") =>
    tripProgress({ shares, milestones, paidByUser: new Map(Object.entries(paid)), today });

  it("shows each milestone's group progress", () => {
    const p = progress({ ada: 4_000_000, bola: 1_000_000 });
    expect(p.total).toBe(20_000_000);
    expect(p.milestones.map((m) => [m.label, m.target, m.paidTowards, m.met])).toEqual([
      ["Deposit", 8_000_000, 5_000_000, false],
      ["Balance", 20_000_000, 5_000_000, false],
    ]);
    expect(p.fullyFunded).toBe(false);
  });

  it("doesn't let one person's overpayment cover another's shortfall", () => {
    // The pot holds ₦200,000 (the total), but Bola still owes.
    const p = progress({ ada: 15_000_000, bola: 5_000_000 });
    expect(p.milestones[1]).toMatchObject({ paidTowards: 15_000_000, met: false });
    expect(p.fullyFunded).toBe(false);
    expect(p.members.map((m) => [m.name, m.status, m.overpaid])).toEqual([
      ["Ada", "paid", 5_000_000],
      ["Bola", "on_track", 0],
    ]);
  });

  it("is fully funded once everyone has paid their share", () => {
    const p = progress({ ada: 10_000_000, bola: 10_000_000 });
    expect(p.fullyFunded).toBe(true);
    expect(p.milestones.every((m) => m.met)).toBe(true);
  });

  it("stays fully funded after leftovers are refunded, and says who got what back", () => {
    const p = tripProgress({
      shares,
      milestones,
      paidByUser: new Map([["ada", 10_000_000], ["bola", 10_000_000]]),
      refundedByUser: new Map([["bola", 1_000_000]]),
      today: "2026-12-30",
    });
    expect(p.fullyFunded).toBe(true);
    expect(p.milestones.every((m) => m.met)).toBe(true);
    expect(p.members.map((m) => [m.name, m.status, m.refunded])).toEqual([
      ["Ada", "paid", 0],
      ["Bola", "paid", 1_000_000],
    ]);
  });
});
