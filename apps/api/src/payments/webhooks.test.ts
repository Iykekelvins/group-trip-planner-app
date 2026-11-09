import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Contribution, Refund } from "@trip/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { ledgerEntries, payments, webhookEvents } from "../db/schema.js";
import { env } from "../env.js";
import { startTestApp } from "../test/start-test-app.js";
import { createFundingTrip } from "../test/trips.js";
import { bachsEvents, signedDelivery } from "../test/webhooks.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

// A pending ₦50,000 payment from Bola, started through the real API.
async function pendingPayment() {
  const { people, base } = await createFundingTrip({ baseUrl, db }, { Ada: 10_000_000, Bola: 10_000_000 });
  const { body } = await people.Bola!.post<Contribution>(`${base}/contributions`, { amount: 5_000_000 }, {
    "Idempotency-Key": randomUUID(),
  });
  return body.paymentId;
}

// Sends a delivery to the webhook endpoint, signed like Bachs (or with another secret, to forge one).
async function deliver(event: object, secret: string = env.BACHS_WEBHOOK_SECRET!) {
  const { body, headers } = signedDelivery(event, secret);
  const res = await fetch(`${baseUrl}/webhooks/bachs`, { method: "POST", headers, body });
  return { status: res.status, body: (await res.json()) as unknown };
}

const entriesFor = (paymentId: string) =>
  db
    .select({ kind: ledgerEntries.kind, amount: ledgerEntries.amount })
    .from(ledgerEntries)
    .where(eq(ledgerEntries.paymentId, paymentId));
const paymentRow = async (paymentId: string) => (await db.select().from(payments).where(eq(payments.id, paymentId)))[0]!;

describe("a successful payment", () => {
  it("credits the ledger with what arrived, and records the fee separately", async () => {
    const paymentId = await pendingPayment();

    const res = await deliver(bachsEvents.succeeded(paymentId, "50000.00", { fee: "750.00" }));
    expect(res).toEqual({ status: 200, body: { received: true } });

    expect(await entriesFor(paymentId)).toEqual(
      expect.arrayContaining([
        { kind: "contribution", amount: 5_000_000 },
        { kind: "processing_fee", amount: -75_000 },
      ]),
    );
    expect(await paymentRow(paymentId)).toMatchObject({ status: "succeeded", amountPaid: 5_000_000, fee: 75_000 });
  });

  it("is credited once, however many times Bachs delivers it", async () => {
    const paymentId = await pendingPayment();
    const event = bachsEvents.succeeded(paymentId, "50000.00");

    const results = await Promise.all([deliver(event), deliver(event), deliver(event)]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    await deliver(event);

    expect((await entriesFor(paymentId)).filter((e) => e.kind === "contribution")).toHaveLength(1);
  });

  it("credits what actually arrived on an over- or underpayment", async () => {
    const over = await pendingPayment();
    await deliver(bachsEvents.succeeded(over, "50000.00", { status: "OVERPAID", received: "52000.00" }));
    expect(await entriesFor(over)).toContainEqual({ kind: "contribution", amount: 5_200_000 });

    const under = await pendingPayment();
    await deliver(bachsEvents.underpaid(under, "30000.00", "50000.00"));
    expect(await entriesFor(under)).toEqual([{ kind: "contribution", amount: 3_000_000 }]);
  });

  it("keeps the first credit if a different success event arrives for the same payment", async () => {
    const paymentId = await pendingPayment();
    await deliver(bachsEvents.underpaid(paymentId, "30000.00", "50000.00"));
    await deliver(bachsEvents.succeeded(paymentId, "50000.00"));

    // Ledger and payment row agree with each other: the first credit stands.
    expect(await entriesFor(paymentId)).toEqual([{ kind: "contribution", amount: 3_000_000 }]);
    expect((await paymentRow(paymentId)).amountPaid).toBe(3_000_000);
  });

  it("counts money that arrives after the checkout was marked expired", async () => {
    const paymentId = await pendingPayment();
    await deliver(bachsEvents.expired(paymentId));
    expect((await paymentRow(paymentId)).status).toBe("expired");

    await deliver(bachsEvents.succeeded(paymentId, "50000.00"));
    expect((await paymentRow(paymentId)).status).toBe("succeeded");
    expect(await entriesFor(paymentId)).toContainEqual({ kind: "contribution", amount: 5_000_000 });
  });
});

describe("when the payer pays Bachs' fee on top", () => {
  // Bachs reports the total charged (our ₦50,000 plus a ₦750 fee) and no fee amount.
  it("counts only what they meant to pay, and the trip carries no fee", async () => {
    const paymentId = await pendingPayment();
    await deliver(bachsEvents.succeeded(paymentId, "50750.00", { fee: null, feeBearer: "customer" }));

    expect(await entriesFor(paymentId)).toEqual([{ kind: "contribution", amount: 5_000_000 }]);
    expect(await paymentRow(paymentId)).toMatchObject({ status: "succeeded", amountPaid: 5_000_000, fee: 75_000 });
  });

  it("takes the fee off an over- or underpayment too", async () => {
    const over = await pendingPayment();
    await deliver(bachsEvents.succeeded(over, "50750.00", { fee: null, feeBearer: "customer", status: "OVERPAID", received: "52750.00" }));
    expect(await entriesFor(over)).toEqual([{ kind: "contribution", amount: 5_200_000 }]);

    const under = await pendingPayment();
    await deliver(bachsEvents.underpaid(under, "30750.00", "50750.00", "customer"));
    expect(await entriesFor(under)).toEqual([{ kind: "contribution", amount: 3_000_000 }]);
  });

  it("lets everyone be refunded in full, in any order", async () => {
    const { people, base, tripId } = await createFundingTrip({ baseUrl, db }, { Ada: 8_000_000, Bola: 8_000_000, Chidi: 8_000_000 });
    const [ada, bola, chidi] = [people.Ada!, people.Bola!, people.Chidi!];
    // Different amounts and fees for each: ₦80,000 by card (2%), ₦30,000 + ₦50,000 by transfer (1.5%).
    const pay = async (who: typeof ada, amount: number, charged: string) => {
      const { body } = await who.post<Contribution>(`${base}/contributions`, { amount }, { "Idempotency-Key": randomUUID() });
      await deliver(bachsEvents.succeeded(body.paymentId, charged, { fee: null, feeBearer: "customer" }));
    };
    await pay(ada, 8_000_000, "81600.00");
    await pay(bola, 3_000_000, "30450.00");
    await pay(bola, 5_000_000, "50750.00");
    await pay(chidi, 8_000_000, "81600.00");

    for (const who of [bola, chidi, ada]) {
      const res = await ada.post<Refund>(`${base}/refunds`, { userId: who.user.id, amount: 8_000_000 });
      expect(res.status).toBe(201);
    }
    // Everyone got back exactly what they put toward the trip, and it's left holding nothing.
    const left = await db.select({ amount: ledgerEntries.amount }).from(ledgerEntries).where(eq(ledgerEntries.tripId, tripId));
    expect(left.reduce((sum, e) => sum + e.amount, 0)).toBe(0);
  });
});

describe("failures and expiries", () => {
  it("mark a pending payment, without touching the ledger", async () => {
    const paymentId = await pendingPayment();
    await deliver(bachsEvents.failed(paymentId));
    expect((await paymentRow(paymentId)).status).toBe("failed");
    expect(await entriesFor(paymentId)).toEqual([]);
  });

  it("never undo a payment that succeeded", async () => {
    const paymentId = await pendingPayment();
    await deliver(bachsEvents.succeeded(paymentId, "50000.00"));
    await deliver(bachsEvents.expired(paymentId));
    await deliver(bachsEvents.failed(paymentId));
    expect((await paymentRow(paymentId)).status).toBe("succeeded");
  });
});

describe("deliveries we don't act on", () => {
  it("refuses a forged delivery, and records nothing", async () => {
    const paymentId = await pendingPayment();
    const event = bachsEvents.succeeded(paymentId, "50000.00");

    const res = await deliver(event, "attacker-secret");
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "invalid_webhook" });
    expect(await entriesFor(paymentId)).toEqual([]);
    expect(await db.select().from(webhookEvents).where(eq(webhookEvents.eventId, event.id))).toEqual([]);
  });

  it("acknowledges payments that aren't ours (e.g. from the Phase 1 spike) without acting", async () => {
    const event = bachsEvents.succeeded("ORD-20260922-1041", "75000.00");
    expect((await deliver(event)).status).toBe(200);
    const [recorded] = await db.select().from(webhookEvents).where(eq(webhookEvents.eventId, event.id));
    expect(recorded?.outcome).toBe("unknown_payment");
  });

  it("won't credit another currency", async () => {
    const paymentId = await pendingPayment();
    await deliver(bachsEvents.succeeded(paymentId, "35.50", { currency: "USD" }));
    expect(await entriesFor(paymentId)).toEqual([]);
    expect((await paymentRow(paymentId)).status).toBe("pending");
  });

  it("acknowledges and ignores event types we don't use", async () => {
    const event = { id: `evt_${randomUUID()}`, type: "payout.paid", data: {} };
    expect((await deliver(event)).status).toBe(200);
    const [recorded] = await db.select().from(webhookEvents).where(eq(webhookEvents.eventId, event.id));
    expect(recorded?.outcome).toBe("ignored");
  });
});
