import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { ApiError, Contribution } from "@trip/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { groupMembers, ledgerEntries, payments as paymentsTable, trips } from "../db/schema.js";
import { createUser, type TestUser } from "../test/client.js";
import { type FakePaymentProvider, startTestApp } from "../test/start-test-app.js";
import { createFundingTrip } from "../test/trips.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;
let provider: FakePaymentProvider;

beforeAll(async () => {
  ({ app, baseUrl, db, payments: provider } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

// Bola's share is ₦100,000: 40% (₦40,000) due first.
const fundingTrip = () => createFundingTrip({ baseUrl, db }, { Ada: 10_000_000, Bola: 10_000_000 });

const pay = (user: TestUser, base: string, body: object = {}, key: string = randomUUID()) =>
  user.post<Contribution>(`${base}/contributions`, body, { "Idempotency-Key": key });

const callsFor = (paymentId: string) => provider.calls.filter((c) => c.reference === paymentId);

describe("starting a contribution", () => {
  it("records a pending payment, then asks the provider for a checkout", async () => {
    const { people: { Bola: bola }, tripId, base } = await fundingTrip();

    const res = await pay(bola!, base, { amount: 2_500_000 });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: "pending", amountRequested: 2_500_000, amountPaid: null });
    expect(res.body.checkoutUrl).toBe(`https://pay.example/${res.body.paymentId}`);

    // Our payment id is the provider's reference: every provider payment traces back to our row.
    const [call] = callsFor(res.body.paymentId);
    expect(call).toMatchObject({ amount: 2_500_000, currency: "NGN", reference: res.body.paymentId });
    expect(call!.metadata).toMatchObject({ trip_id: tripId, user_id: bola!.user.id });

    // No money has moved: nothing in the ledger until the provider confirms.
    expect(await db.select().from(ledgerEntries).where(eq(ledgerEntries.tripId, tripId))).toEqual([]);
  });

  it("defaults to the next milestone's instalment", async () => {
    const { people: { Bola: bola }, base } = await fundingTrip();
    expect((await pay(bola!, base)).body.amountRequested).toBe(4_000_000);
  });

  it("only takes between ₦100 and what's still owed", async () => {
    const { people: { Bola: bola }, base } = await fundingTrip();
    for (const amount of [10_000_001, 9_999]) {
      const res = await pay(bola!, base, { amount });
      expect(res.status).toBe(400);
      expect((res.body as unknown as ApiError).issues).toEqual({ amount: ["Pay between ₦100.00 and ₦100000.00"] });
    }
  });

  it("is only for people going", async () => {
    const { group, base } = await fundingTrip();
    // Chidi is in the group, but not on this trip.
    const chidi = await createUser({ baseUrl, db }, "Chidi");
    await db.insert(groupMembers).values({ groupId: group.id, userId: chidi.user.id });

    const res = await pay(chidi, base);
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ error: "not_going" });
  });

  it("only works while the trip is collecting", async () => {
    const { people: { Ada: ada }, tripId, base } = await fundingTrip();
    await db.update(trips).set({ status: "confirmed" }).where(eq(trips.id, tripId));
    const res = await pay(ada!, base);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "not_funding" });
  });

  it("requires an Idempotency-Key", async () => {
    const { people: { Bola: bola }, base } = await fundingTrip();
    const res = await bola!.post(`${base}/contributions`, {});
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "idempotency_key_required" });
  });
});

describe("retries never create a second payment", () => {
  it("returns the same payment for the same key, without calling the provider again", async () => {
    const { people: { Bola: bola }, base } = await fundingTrip();
    const key = randomUUID();
    const first = await pay(bola!, base, {}, key);
    const retry = await pay(bola!, base, {}, key);

    expect(retry.body.paymentId).toBe(first.body.paymentId);
    expect(retry.body.checkoutUrl).toBe(first.body.checkoutUrl);
    expect(callsFor(first.body.paymentId)).toHaveLength(1);
  });

  it("survives a double-tap: simultaneous requests with one key make one payment", async () => {
    const { people: { Bola: bola }, tripId, base } = await fundingTrip();
    const key = randomUUID();
    const results = await Promise.all([pay(bola!, base, {}, key), pay(bola!, base, {}, key), pay(bola!, base, {}, key)]);

    expect(new Set(results.map((r) => r.body.paymentId)).size).toBe(1);
    const rows = await db
      .select()
      .from(paymentsTable)
      .where(and(eq(paymentsTable.tripId, tripId), eq(paymentsTable.userId, bola!.user.id)));
    expect(rows).toHaveLength(1);
  });

  it("recovers when the provider was down: the retry reuses the same payment and reference", async () => {
    const { people: { Bola: bola }, base } = await fundingTrip();
    const key = randomUUID();

    provider.failNextCheckoutFor(bola!.user.id);
    const failed = await pay(bola!, base, {}, key);
    expect(failed.status).toBe(502);
    expect(failed.body).toMatchObject({ error: "payment_provider_unavailable" });

    const retry = await pay(bola!, base, {}, key);
    expect(retry.status).toBe(201);
    expect(retry.body.checkoutUrl).not.toBeNull();
    // Two provider calls, one payment, one reference: Bachs' idempotency returns one checkout.
    expect(callsFor(retry.body.paymentId)).toHaveLength(2);
  });

  it("refuses a key reused for a different amount", async () => {
    const { people: { Bola: bola }, base } = await fundingTrip();
    const key = randomUUID();
    await pay(bola!, base, { amount: 2_000_000 }, key);
    const res = await pay(bola!, base, { amount: 3_000_000 }, key);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "idempotency_key_reused" });
  });
});

describe("checking a payment", () => {
  it("shows a member their own payment, and nobody else's", async () => {
    const { people: { Ada: ada, Bola: bola }, base } = await fundingTrip();
    const { body: started } = await pay(bola!, base);

    const mine = await bola!.get<Contribution>(`${base}/contributions/${started.paymentId}`);
    expect(mine.body).toMatchObject({ paymentId: started.paymentId, status: "pending" });
    expect((await ada!.get(`${base}/contributions/${started.paymentId}`)).status).toBe(404);
  });
});
