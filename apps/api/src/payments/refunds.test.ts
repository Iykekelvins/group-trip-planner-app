import type { INestApplication } from "@nestjs/common";
import type { ApiError, FundingProgress, Refund, TripDetail } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { payFor } from "../test/payments.js";
import { startTestApp } from "../test/start-test-app.js";
import { createFundingTrip, tripInThePast } from "../test/trips.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

// Ada (group admin) and Bola (member) each owe ₦100,000; Ada has paid it all, Bola ₦50,000.
async function tripHolding150k() {
  const trip = await createFundingTrip({ baseUrl, db }, { Ada: 10_000_000, Bola: 10_000_000 });
  await payFor(baseUrl, trip.people.Ada!, trip.base, 10_000_000);
  await payFor(baseUrl, trip.people.Bola!, trip.base, 5_000_000);
  return { ...trip, ada: trip.people.Ada!, bola: trip.people.Bola!, refunds: `${trip.base}/refunds` };
}

describe("recording a refund", () => {
  it("takes it out of the pot and shows it against that person; everyone can see it", async () => {
    const { ada, bola, base, refunds } = await tripHolding150k();

    const res = await ada.post<Refund>(refunds, { userId: bola.user.id, amount: 2_000_000, note: "  Dropped the boat trip  " });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ amount: 2_000_000, to: { name: "Bola" }, note: "Dropped the boat trip", recordedBy: { name: "Ada" } });

    expect((await bola.get<Refund[]>(refunds)).body.map((r) => r.amount)).toEqual([2_000_000]);
    const { body: progress } = await bola.get<FundingProgress>(`${base}/funding/progress`);
    expect(progress.pot).toEqual({ received: 15_000_000, fees: 0, spent: 0, refunded: 2_000_000, held: 13_000_000 });
    // What Bola paid in still counts toward the share; the refund is shown beside it.
    expect(progress.members.find((m) => m.name === "Bola")).toMatchObject({ paid: 5_000_000, refunded: 2_000_000 });
    // ...but it can't be refunded twice: only 30,000 of Bola's is left to give back.
    const tooMuch = await ada.post<ApiError>(refunds, { userId: bola.user.id, amount: 3_000_001 });
    expect(tooMuch.body.issues).toEqual({ amount: ["They've put in ₦30,000"] });
  });

  it("returning leftovers after the trip never makes anyone owe again", async () => {
    const trip = await createFundingTrip({ baseUrl, db }, { Ada: 10_000_000, Bola: 10_000_000 });
    const [ada, bola] = [trip.people.Ada!, trip.people.Bola!];
    await payFor(baseUrl, ada, trip.base, 10_000_000);
    await payFor(baseUrl, bola, trip.base, 10_000_000);
    expect((await ada.get<TripDetail>(trip.base)).body.status).toBe("funded");
    await ada.post(`${trip.base}/spending`, { amount: 18_000_000, description: "Villa" });
    await tripInThePast(db, trip.tripId);
    expect((await ada.get<TripDetail>(trip.base)).body.status).toBe("completed");

    // ₦20,000 left: ₦10,000 back to each.
    for (const u of [ada, bola]) {
      expect((await ada.post(`${trip.base}/refunds`, { userId: u.user.id, amount: 1_000_000 })).status).toBe(201);
    }
    const { body: progress } = await bola.get<FundingProgress>(`${trip.base}/funding/progress`);
    expect(progress.fullyFunded).toBe(true);
    expect(progress.milestones.every((m) => m.met)).toBe(true);
    for (const m of progress.members) {
      expect(m).toMatchObject({ paid: 10_000_000, refunded: 1_000_000, remaining: 0, nextDue: null, status: "paid", overpaid: 0 });
    }
    expect(progress.pot).toMatchObject({ received: 20_000_000, spent: 18_000_000, refunded: 2_000_000, held: 0 });
  });

  it("never returns more than that person put in", async () => {
    const { ada, bola, refunds } = await tripHolding150k();
    const res = await ada.post<ApiError>(refunds, { userId: bola.user.id, amount: 5_000_001 });
    expect(res.status).toBe(400);
    expect(res.body.issues).toEqual({ amount: ["They've put in ₦50,000"] });

    // All of it is fine; after that, there's nothing left of theirs to return.
    expect((await ada.post(refunds, { userId: bola.user.id, amount: 5_000_000 })).status).toBe(201);
    const again = await ada.post<ApiError>(refunds, { userId: bola.user.id, amount: 100 });
    expect(again.body.issues).toEqual({ userId: ["They haven't paid anything into this trip"] });
  });

  it("never returns more than the trip holds (money already spent stays spent)", async () => {
    const { ada, base, refunds } = await tripHolding150k();
    await ada.post(`${base}/spending`, { amount: 12_000_000, description: "Villa" });
    const res = await ada.post<ApiError>(refunds, { userId: ada.user.id, amount: 5_000_000 });
    expect(res.body.issues).toEqual({ amount: ["The trip holds ₦30,000"] });
  });

  it("never refunds the same money twice, even when two refunds race", async () => {
    const { ada, refunds } = await tripHolding150k();
    const [first, second] = await Promise.all([
      ada.post(refunds, { userId: ada.user.id, amount: 10_000_000 }),
      ada.post(refunds, { userId: ada.user.id, amount: 10_000_000 }),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 400]);
    expect((await ada.get<Refund[]>(refunds)).body).toHaveLength(1);
  });

  it("is the group owner's job", async () => {
    const { bola, refunds } = await tripHolding150k();
    expect((await bola.post(refunds, { userId: bola.user.id, amount: 100 })).status).toBe(403);
  });

  it("validates who and how much", async () => {
    const { ada, refunds } = await tripHolding150k();
    const res = await ada.post<ApiError>(refunds, { userId: "not-a-uuid", amount: 0 });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.issues!).sort()).toEqual(["amount", "userId"]);
  });

  it("refunding everyone lets the trip be cancelled; then there's nothing left to refund", async () => {
    const { ada, bola, base, refunds } = await tripHolding150k();
    expect((await ada.post<ApiError>(`${base}/status`, { to: "cancelled" })).body.error).toBe("holds_money");

    await ada.post(refunds, { userId: ada.user.id, amount: 10_000_000 });
    await ada.post(refunds, { userId: bola.user.id, amount: 5_000_000 });
    expect((await ada.post<TripDetail>(`${base}/status`, { to: "cancelled" })).body.status).toBe("cancelled");

    const after = await ada.post<ApiError>(refunds, { userId: ada.user.id, amount: 100 });
    expect(after.status).toBe(409);
    expect(after.body.error).toBe("not_holding_money");
  });
});
