import type { INestApplication } from "@nestjs/common";
import { type ApiError, type BudgetItem, type FundingPlan, type TripDetail, todayIn } from "@trip/shared";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { fundingMilestones, ledgerEntries, tripBudgetItems, tripShares } from "../db/schema.js";
import { createGroup } from "../test/groups.js";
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

const inDays = (n: number) => todayIn(GROUP_TIME_ZONE, new Date(Date.now() + n * 86_400_000));

// A trip with Ada, Bola and Chidi going, a ₦250,000 budget, and (unless told otherwise)
// a valid 40% / 100% schedule: ready to start funding.
async function readyTrip({ withMilestones = true } = {}) {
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
  if (withMilestones) {
    await ada.put(`${base}/funding/milestones`, {
      milestones: [
        { label: "Deposit", dueOn: inDays(30), cumulativeBps: 4000 },
        { label: "Balance", dueOn: inDays(60), cumulativeBps: 10_000 },
      ],
    });
  }
  return { tripId: trip.id, ada, bola: bola!, base, funding: `${base}/funding` };
}

const frozenShares = (tripId: string) => db.select().from(tripShares).where(eq(tripShares.tripId, tripId));

describe("starting funding", () => {
  it("freezes everyone's share and moves the trip to funding", async () => {
    const { tripId, ada, base, funding } = await readyTrip();

    const res = await ada.post<FundingPlan>(`${funding}/start`);
    expect(res.status).toBe(200);
    expect(res.body.locked).toBe(true);
    expect(res.body.problems).toEqual([]);

    const shares = await frozenShares(tripId);
    expect(shares.map((s) => s.amount).sort()).toEqual([8_333_333, 8_333_333, 8_333_334]);
    expect(shares.reduce((sum, s) => sum + s.amount, 0)).toBe(25_000_000);
    expect((await ada.get<TripDetail>(base)).body.status).toBe("funding");
  });

  it("refuses while the plan has problems, and changes nothing", async () => {
    const { tripId, ada, base, funding } = await readyTrip({ withMilestones: false });

    const res = await ada.post<ApiError>(`${funding}/start`);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: "plan_not_ready",
      message: "Fix the funding plan before starting funding",
      issues: { plan: ["no_milestones"] },
    });
    expect(await frozenShares(tripId)).toEqual([]);
    expect((await ada.get<TripDetail>(base)).body.status).toBe("planning");
  });

  it("waits for the trip's dates", async () => {
    const { ada, base, funding } = await readyTrip();
    await ada.put(base, { title: "Easter", destination: "Zanzibar" }); // dates not fixed after all
    const res = await ada.post<ApiError>(`${funding}/start`);
    expect(res.status).toBe(409);
    expect(res.body.issues?.plan).toContain("no_dates");
  });

  it("is the organiser's call", async () => {
    const { bola, funding } = await readyTrip();
    expect((await bola.post(`${funding}/start`)).status).toBe(403);
  });

  it("happens once", async () => {
    const { ada, funding } = await readyTrip();
    await ada.post(`${funding}/start`);
    expect((await ada.post(`${funding}/start`)).status).toBe(409);
  });

  it("must go through the start-funding action, not the plain status change", async () => {
    const { ada, base } = await readyTrip();
    const res = await ada.post(`${base}/status`, { to: "funding" });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "use_start_funding" });
  });
});

describe("once funding has started", () => {
  it("locks the budget, split, milestones and who's going", async () => {
    const { ada, base, funding } = await readyTrip();
    const { body: item } = await ada.post<BudgetItem>(`${base}/budget`, { category: "food", label: "Food", amount: 100 });
    await ada.post(`${funding}/start`);

    const attempts = [
      await ada.post(`${base}/budget`, { category: "food", label: "More", amount: 1 }),
      await ada.patch(`${base}/budget/${item.id}`, { amount: 1 }),
      await ada.put(`${funding}/split`, { type: "equal" }),
      await ada.put(`${funding}/milestones`, { milestones: [{ label: "All", dueOn: inDays(10), cumulativeBps: 10_000 }] }),
      await ada.put(`${base}/participants`, { participantIds: [ada.user.id] }),
    ];
    expect(attempts.map((r) => r.status)).toEqual([409, 409, 409, 409, 409]);
  });

  it("shows the frozen plan, even after a deadline has passed", async () => {
    const { tripId, ada, funding } = await readyTrip();
    const { body: started } = await ada.post<FundingPlan>(`${funding}/start`);

    // Time passes: the first deadline is now behind us. A live preview would call that a problem;
    // a plan that's already running must not.
    await db
      .update(fundingMilestones)
      .set({ dueOn: inDays(-5) })
      .where(and(eq(fundingMilestones.tripId, tripId), eq(fundingMilestones.label, "Deposit")));
    const { body: later } = await ada.get<FundingPlan>(funding);
    expect(later.problems).toEqual([]);
    expect(later.locked).toBe(true);
    expect(later.shares.map((s) => s.amount)).toEqual(started.shares.map((s) => s.amount));
  });

  it("can still be cancelled by the organiser", async () => {
    const { ada, base, funding } = await readyTrip();
    await ada.post(`${funding}/start`);
    expect((await ada.post<TripDetail>(`${base}/status`, { to: "cancelled" })).body.status).toBe("cancelled");
  });

  // Cancelling would strand members' money: it has to be refunded first.
  it("can't be cancelled while it holds members' money", async () => {
    const { tripId, ada, base, funding } = await readyTrip();
    await ada.post(`${funding}/start`);
    await db.insert(ledgerEntries).values({ tripId, userId: ada.user.id, kind: "contribution", amount: 5_000_000 });

    const res = await ada.post(`${base}/status`, { to: "cancelled" });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "holds_money", message: "The trip still holds ₦50,000. Refund everyone first, then cancel it." });
    expect((await ada.get<TripDetail>(base)).body.status).toBe("funding");

    // Once the pot is back to nothing (here: an adjustment), it can be.
    await db.insert(ledgerEntries).values({ tripId, kind: "adjustment", amount: -5_000_000 });
    expect((await ada.post<TripDetail>(`${base}/status`, { to: "cancelled" })).body.status).toBe("cancelled");
  });
});

describe("a budget edit racing the start of funding", () => {
  // Smoke test (timing can't be forced): whatever order they land in, the frozen shares must add up
  // to the budget as it stands. The trip lock makes the edit land wholly before the freeze, or be
  // refused after it; never in between.
  it("never leaves the frozen shares disagreeing with the budget", async () => {
    const { tripId, ada, base, funding } = await readyTrip();

    const [start, edit] = await Promise.all([
      ada.post(`${funding}/start`),
      ada.post(`${base}/budget`, { category: "food", label: "Late addition", amount: 3_000_000 }),
    ]);
    expect(start.status).toBe(200);
    expect([201, 409]).toContain(edit.status);

    const [{ budget }] = (await db
      .select({ budget: sql<number>`coalesce(sum(${tripBudgetItems.amount}), 0)::bigint` })
      .from(tripBudgetItems)
      .where(eq(tripBudgetItems.tripId, tripId))) as [{ budget: number }];
    const frozen = (await frozenShares(tripId)).reduce((sum, s) => sum + s.amount, 0);
    expect(frozen).toBe(Number(budget));
  });
});
