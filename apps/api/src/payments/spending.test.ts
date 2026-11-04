import type { INestApplication } from "@nestjs/common";
import type { ApiError, FundingProgress, Spend } from "@trip/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { fundingMilestones, trips } from "../db/schema.js";
import { payFor } from "../test/payments.js";
import { startTestApp } from "../test/start-test-app.js";
import { createFundingTrip } from "../test/trips.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

// Ada (group admin) and Bola (member) each owe ₦100,000; ₦150,000 has been paid in so far.
async function tripHolding150k() {
  const trip = await createFundingTrip({ baseUrl, db }, { Ada: 10_000_000, Bola: 10_000_000 });
  await payFor(baseUrl, trip.people.Ada!, trip.base, 10_000_000);
  await payFor(baseUrl, trip.people.Bola!, trip.base, 5_000_000);
  return { ...trip, ada: trip.people.Ada!, bola: trip.people.Bola!, spending: `${trip.base}/spending` };
}

describe("recording spending", () => {
  it("takes it out of the pot, and every member can see it", async () => {
    const { ada, bola, tripId, base, spending } = await tripHolding150k();
    const [deposit] = await db.select().from(fundingMilestones).where(eq(fundingMilestones.tripId, tripId));

    const res = await ada.post<Spend>(spending, {
      amount: 12_000_000,
      description: "  Villa deposit, Airbnb  ",
      milestoneId: deposit!.id,
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      amount: 12_000_000,
      description: "Villa deposit, Airbnb",
      milestone: { id: deposit!.id, label: "Deposit" },
      recordedBy: { name: "Ada" },
    });

    expect((await bola.get<Spend[]>(spending)).body.map((s) => s.description)).toEqual(["Villa deposit, Airbnb"]);
    const { body: progress } = await bola.get<FundingProgress>(`${base}/funding/progress`);
    expect(progress.pot).toEqual({ received: 15_000_000, fees: 0, spent: 12_000_000, refunded: 0, held: 3_000_000 });
  });

  it("can't spend more than the trip holds", async () => {
    const { ada, spending } = await tripHolding150k();
    const res = await ada.post<ApiError>(spending, { amount: 15_000_001, description: "Too much" });
    expect(res.status).toBe(400);
    expect(res.body.issues).toEqual({ amount: ["The trip holds ₦150,000"] });

    // Exactly what it holds is fine.
    expect((await ada.post(spending, { amount: 15_000_000, description: "Everything" })).status).toBe(201);
  });

  // Smoke test only: it passed even with the lock removed, because the two requests rarely overlap
  // closely enough. The trip lock in SpendingService.record is what prevents the overspend (without
  // it, both could read "₦150,000 held" before either writes); this checks the outcome when they do.
  it("never overspends, even when two spends race for the same money", async () => {
    // Each fits on its own (₦100,000 of ₦150,000), but not both.
    const { ada, spending } = await tripHolding150k();
    const results = await Promise.all([
      ada.post(spending, { amount: 10_000_000, description: "Flights" }),
      ada.post(spending, { amount: 10_000_000, description: "Hotel" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
  });

  it("is the group owner's job", async () => {
    const { bola, spending } = await tripHolding150k();
    expect((await bola.post(spending, { amount: 100, description: "Snacks" })).status).toBe(403);
  });

  it("happens while the trip holds money, and after it, but not once it's cancelled", async () => {
    const { ada, tripId, spending } = await tripHolding150k();
    await db.update(trips).set({ status: "funded" }).where(eq(trips.id, tripId));
    expect((await ada.post(spending, { amount: 100, description: "Still fine" })).status).toBe(201);
    // Receipts come in once everyone's home.
    await db.update(trips).set({ status: "completed" }).where(eq(trips.id, tripId));
    expect((await ada.post(spending, { amount: 100, description: "Taxi home" })).status).toBe(201);

    await db.update(trips).set({ status: "cancelled" }).where(eq(trips.id, tripId));
    const res = await ada.post(spending, { amount: 100, description: "Too late" });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "not_holding_money" });
  });

  it("validates the input, including the milestone belonging to this trip", async () => {
    const { ada, spending } = await tripHolding150k();
    const other = await createFundingTrip({ baseUrl, db }, { Ada: 100 });
    const [theirMilestone] = await db.select().from(fundingMilestones).where(eq(fundingMilestones.tripId, other.tripId));

    expect((await ada.post(spending, { amount: 0, description: "x" })).status).toBe(400);
    expect((await ada.post(spending, { amount: 100, description: "  " })).status).toBe(400);
    const res = await ada.post<ApiError>(spending, { amount: 100, description: "x", milestoneId: theirMilestone!.id });
    expect(res.status).toBe(400);
    expect(res.body.issues).toEqual({ milestoneId: ["That milestone isn't part of this trip"] });
  });
});
