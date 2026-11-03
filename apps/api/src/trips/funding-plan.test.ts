import type { INestApplication } from "@nestjs/common";
import { type ApiError, type FundingPlan, type TripDetail, todayIn } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { createGroup } from "../test/groups.js";
import { newTrip } from "../test/trips.js";
import { startTestApp } from "../test/start-test-app.js";
import { GROUP_TIME_ZONE } from "./funding.service.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

// Dates relative to today (in the group's time zone), so these tests don't expire.
const inDays = (n: number) => todayIn(GROUP_TIME_ZONE, new Date(Date.now() + n * 86_400_000));

// Confirmed trip starting in 90 days; Ada organises, Ada, Bola and Chidi go; ₦250,000 budget.
async function plannedTrip() {
  const { group, admin: ada, members: [bola, chidi] } = await createGroup({ baseUrl, db }, "Bola", "Chidi");
  const { body: trip } = await ada.post<TripDetail>(`/groups/${group.id}/trips`, {
    title: "Easter",
    destination: "Zanzibar",
    startsOn: inDays(90),
    endsOn: inDays(95),
    participantIds: [ada.user.id, bola!.user.id, chidi!.user.id],
  });
  const base = `/groups/${group.id}/trips/${trip.id}`;
  await ada.post(`${base}/budget`, { category: "accommodation", label: "Villa", amount: 25_000_000 });
  return { ada, bola: bola!, chidi: chidi!, base, funding: `${base}/funding` };
}

const twoMilestones = () => ({
  milestones: [
    { label: "Villa deposit", dueOn: inDays(30), cumulativeBps: 4000 },
    { label: "Balance", dueOn: inDays(60), cumulativeBps: 10_000 },
  ],
});

describe("the funding plan", () => {
  it("lists what's missing before anything is set up", async () => {
    const { ada, funding } = await plannedTrip();
    const { body } = await ada.get<FundingPlan>(funding);
    expect(body.problems).toEqual([{ code: "no_milestones" }]);
    // Equal split is the default, so shares are already known (just no schedule yet).
    expect(body.shares.map((s) => s.amount).sort()).toEqual([8_333_333, 8_333_333, 8_333_334]);
  });

  it("is ready once milestones are set, with each person's schedule", async () => {
    const { ada, funding } = await plannedTrip();
    const res = await ada.put<FundingPlan>(`${funding}/milestones`, twoMilestones());
    expect(res.status).toBe(200);
    expect(res.body.problems).toEqual([]);
    expect(res.body.milestones.map((m) => [m.label, m.cumulativeBps])).toEqual([
      ["Villa deposit", 4000],
      ["Balance", 10_000],
    ]);
    for (const share of res.body.shares) {
      expect(share.schedule).toHaveLength(2);
      expect(share.schedule.reduce((sum, e) => sum + e.instalment, 0)).toBe(share.amount);
    }
  });

  it("can be seen by every member", async () => {
    const { chidi, funding } = await plannedTrip();
    expect((await chidi.get(funding)).status).toBe(200);
  });

  it("can be drafted before the dates are fixed, but isn't ready", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { base } = await newTrip(admin, group.id, { startsOn: undefined, endsOn: undefined });
    const res = await admin.get<FundingPlan>(`${base}/funding`);
    expect(res.status).toBe(200);
    expect(res.body.problems.map((p) => p.code)).toContain("no_dates");
  });

  it("follows budget changes live", async () => {
    const { ada, base, funding } = await plannedTrip();
    await ada.post(`${base}/budget`, { category: "food", label: "Food", amount: 5_000_000 });
    expect((await ada.get<FundingPlan>(funding)).body.total).toBe(30_000_000);
  });
});

describe("custom split", () => {
  it("uses the organiser's amounts when they add up", async () => {
    const { ada, bola, chidi, funding } = await plannedTrip();
    await ada.put(`${funding}/milestones`, twoMilestones());
    const res = await ada.put<FundingPlan>(`${funding}/split`, {
      type: "custom",
      shares: [
        { userId: ada.user.id, amount: 15_000_000 },
        { userId: bola.user.id, amount: 5_000_000 },
        { userId: chidi.user.id, amount: 5_000_000 },
      ],
    });
    expect(res.body.splitType).toBe("custom");
    expect(res.body.problems).toEqual([]);
    expect(res.body.shares.map((s) => [s.name, s.amount])).toEqual([
      ["Ada", 15_000_000],
      ["Bola", 5_000_000],
      ["Chidi", 5_000_000],
    ]);
  });

  it("shows how far off it is, rather than refusing to save", async () => {
    const { ada, bola, chidi, funding } = await plannedTrip();
    const res = await ada.put<FundingPlan>(`${funding}/split`, {
      type: "custom",
      shares: [
        { userId: ada.user.id, amount: 10_000_000 },
        { userId: bola.user.id, amount: 10_000_000 },
        { userId: chidi.user.id, amount: 6_000_000 },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.problems).toContainEqual({ code: "custom_split_mismatch", difference: 1_000_000 });
    // The amounts as saved come back, so the organiser can see and fix them.
    const plan = await ada.get<FundingPlan>(funding);
    expect(plan.body.customShares).toHaveLength(3);
    expect(plan.body.customShares).toContainEqual({ userId: chidi.user.id, amount: 6_000_000 });
  });

  it("must name exactly the people going", async () => {
    const { ada, bola, funding } = await plannedTrip();
    const missingChidi = await ada.put<ApiError>(`${funding}/split`, {
      type: "custom",
      shares: [
        { userId: ada.user.id, amount: 20_000_000 },
        { userId: bola.user.id, amount: 5_000_000 },
      ],
    });
    expect(missingChidi.status).toBe(400);
    expect(missingChidi.body.issues).toEqual({ shares: ["Give an amount for each person going, once each"] });
  });

  it("is flagged as outdated when who's going changes afterwards", async () => {
    const { ada, bola, chidi, base, funding } = await plannedTrip();
    await ada.put(`${funding}/split`, {
      type: "custom",
      shares: [
        { userId: ada.user.id, amount: 10_000_000 },
        { userId: bola.user.id, amount: 10_000_000 },
        { userId: chidi.user.id, amount: 5_000_000 },
      ],
    });
    await ada.put(`${base}/participants`, { participantIds: [ada.user.id, bola.user.id] });
    expect((await ada.get<FundingPlan>(funding)).body.problems).toContainEqual({ code: "custom_split_outdated" });
  });

  it("can go back to equal", async () => {
    const { ada, bola, chidi, funding } = await plannedTrip();
    await ada.put(`${funding}/split`, {
      type: "custom",
      shares: [ada, bola, chidi].map((p) => ({ userId: p.user.id, amount: 1 })),
    });
    const res = await ada.put<FundingPlan>(`${funding}/split`, { type: "equal" });
    expect(res.body.splitType).toBe("equal");
    expect(res.body.shares.map((s) => s.amount).sort()).toEqual([8_333_333, 8_333_333, 8_333_334]);
  });
});

describe("milestones", () => {
  it("rejects a schedule that doesn't make sense, as a whole", async () => {
    const { ada, funding } = await plannedTrip();
    const res = await ada.put<ApiError>(`${funding}/milestones`, {
      milestones: [
        { label: "Deposit", dueOn: inDays(30), cumulativeBps: 4000 },
        { label: "Rest", dueOn: inDays(60), cumulativeBps: 9000 },
      ],
    });
    expect(res.status).toBe(400);
    expect(res.body.issues).toEqual({ milestones: ["The last milestone must be 100%"] });
  });

  it("flags deadlines in the past or after the trip starts", async () => {
    const { ada, funding } = await plannedTrip();
    const { body } = await ada.put<FundingPlan>(`${funding}/milestones`, {
      milestones: [
        { label: "Too early", dueOn: inDays(-1), cumulativeBps: 5000 },
        { label: "Too late", dueOn: inDays(91), cumulativeBps: 10_000 },
      ],
    });
    expect(body.problems.map((p) => p.code)).toEqual(["milestone_in_past", "milestone_after_trip_start"]);
  });

  it("are the organiser's to set", async () => {
    const { bola, funding } = await plannedTrip();
    expect((await bola.put(`${funding}/milestones`, twoMilestones())).status).toBe(403);
    expect((await bola.put(`${funding}/split`, { type: "equal" })).status).toBe(403);
  });
});
