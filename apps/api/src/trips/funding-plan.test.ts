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

const payBy = () => ({ payBy: inDays(60) });

describe("the funding plan", () => {
  it("lists what's missing before anything is set up", async () => {
    const { ada, funding } = await plannedTrip();
    const { body } = await ada.get<FundingPlan>(funding);
    expect(body.problems).toEqual([{ code: "no_pay_by" }]);
    // Equal split is the default, so shares are already known (just no schedule yet).
    expect(body.shares.map((s) => s.amount).sort()).toEqual([8_333_333, 8_333_333, 8_333_334]);
  });

  it("is ready once the pay-by date is set: everyone's full share, due that day", async () => {
    const { ada, funding } = await plannedTrip();
    const res = await ada.put<FundingPlan>(`${funding}/pay-by`, payBy());
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ problems: [], payBy: inDays(60) });
    for (const share of res.body.shares) {
      expect(share.schedule).toEqual([expect.objectContaining({ dueOn: inDays(60), cumulativeTarget: share.amount })]);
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

  it("gives everyone each-person costs in full, and an equal part of shared ones", async () => {
    const { ada, base, funding } = await plannedTrip(); // ₦250,000 villa, 3 going
    await ada.post(`${base}/budget`, { category: "transport", label: "Flights", amount: 18_000_000, per: "person" });
    const { body } = await ada.get<FundingPlan>(funding);
    expect(body.total).toBe(25_000_000 + 3 * 18_000_000);
    expect(body.shares.map((s) => s.amount).sort()).toEqual([26_333_333, 26_333_333, 26_333_334]);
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
    await ada.put(`${funding}/pay-by`, payBy());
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

describe("the pay-by date", () => {
  it("replaces the one before it", async () => {
    const { ada, funding } = await plannedTrip();
    await ada.put(`${funding}/pay-by`, payBy());
    const { body } = await ada.put<FundingPlan>(`${funding}/pay-by`, { payBy: inDays(45) });
    expect(body.milestones).toHaveLength(1);
    expect(body.payBy).toBe(inDays(45));
  });

  it("needs the trip's dates first", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { base } = await newTrip(admin, group.id, { startsOn: undefined, endsOn: undefined });
    const res = await admin.put(`${base}/funding/pay-by`, { payBy: inDays(30) });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "no_dates", message: "Set the trip's dates first" });
  });

  it("must be a date", async () => {
    const { ada, funding } = await plannedTrip();
    const res = await ada.put<ApiError>(`${funding}/pay-by`, { payBy: "soon" });
    expect(res.status).toBe(400);
    expect(res.body.issues).toEqual({ payBy: ["Pick a date"] });
  });

  it("is flagged if it's passed or after the trip starts", async () => {
    const { ada, funding } = await plannedTrip();
    expect((await ada.put<FundingPlan>(`${funding}/pay-by`, { payBy: inDays(-1) })).body.problems).toEqual([{ code: "pay_by_passed" }]);
    expect((await ada.put<FundingPlan>(`${funding}/pay-by`, { payBy: inDays(91) })).body.problems).toEqual([
      { code: "pay_by_after_trip_start" },
    ]);
  });

  it("is the organiser's to set", async () => {
    const { bola, funding } = await plannedTrip();
    expect((await bola.put(`${funding}/pay-by`, payBy())).status).toBe(403);
    expect((await bola.put(`${funding}/split`, { type: "equal" })).status).toBe(403);
  });
});
