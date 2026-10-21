import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { Contribution, FundingProgress, TripDetail } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { createUser } from "../test/client.js";
import { deliverSuccess, payFor } from "../test/payments.js";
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

// Ada and Bola each owe ₦100,000: ₦40,000 by the deposit, the rest by the balance.
const fundingTrip = () => createFundingTrip({ baseUrl, db }, { Ada: 10_000_000, Bola: 10_000_000 });

describe("funding progress", () => {
  it("shows each person, each milestone and the pot, from the ledger", async () => {
    const { people: { Ada: ada, Bola: bola }, base } = await fundingTrip();
    await payFor(baseUrl, ada!, base, 4_000_000, "600.00");
    await payFor(baseUrl, bola!, base, 1_000_000, "150.00");

    const { status, body } = await bola!.get<FundingProgress>(`${base}/funding/progress`);
    expect(status).toBe(200);
    expect(body.members.map((m) => [m.name, m.paid, m.remaining, m.status])).toEqual([
      ["Ada", 4_000_000, 6_000_000, "on_track"],
      ["Bola", 1_000_000, 9_000_000, "on_track"],
    ]);
    expect(body.members[1]!.nextDue).toMatchObject({ amount: 3_000_000 });
    expect(body.milestones.map((m) => [m.label, m.target, m.paidTowards, m.met])).toEqual([
      ["Deposit", 8_000_000, 5_000_000, false],
      ["Balance", 20_000_000, 5_000_000, false],
    ]);
    // ₦50,000 received, ₦750 in fees, ₦49,250 actually in the pot.
    expect(body.pot).toEqual({ received: 5_000_000, fees: 75_000, spent: 0, refunded: 0, held: 4_925_000 });
  });

  it("can be seen by any member, but not outsiders", async () => {
    const { base } = await fundingTrip();
    const outsider = await createUser({ baseUrl, db }, "Outsider");
    expect((await outsider.get(`${base}/funding/progress`)).status).toBe(404);
  });
});

describe("becoming funded", () => {
  it("happens automatically when the last person finishes paying", async () => {
    const { people: { Ada: ada, Bola: bola }, base } = await fundingTrip();
    await payFor(baseUrl, ada!, base, 10_000_000);
    expect((await ada!.get<TripDetail>(base)).body.status).toBe("funding");

    await payFor(baseUrl, bola!, base, 10_000_000);
    expect((await ada!.get<TripDetail>(base)).body.status).toBe("funded");
    expect((await ada!.get<FundingProgress>(`${base}/funding/progress`)).body.fullyFunded).toBe(true);
  });

  it("doesn't happen just because the pot reached the total", async () => {
    const { people: { Ada: ada, Bola: bola }, base } = await fundingTrip();
    // Ada pays ₦100,000 then overpays by bank transfer (₦150,000 arrives for a ₦100,000 request).
    const { body: started } = await ada!.post<Contribution>(`${base}/contributions`, { amount: 10_000_000 }, {
      "Idempotency-Key": randomUUID(),
    });
    await deliverSuccess(baseUrl, started.paymentId, 15_000_000);
    await payFor(baseUrl, bola!, base, 5_000_000);

    // The pot holds ₦200,000, the total, but Bola still owes half.
    const { body } = await ada!.get<FundingProgress>(`${base}/funding/progress`);
    expect(body.pot.held).toBe(20_000_000);
    expect(body.fullyFunded).toBe(false);
    expect((await ada!.get<TripDetail>(base)).body.status).toBe("funding");
  });

  it("happens even when the last two payments land at the same moment", async () => {
    // Smoke test: the trip-row lock makes the two credits take turns, so the second sees the first.
    const { people: { Ada: ada, Bola: bola }, base } = await fundingTrip();
    const start = (user: typeof ada) =>
      user!.post<Contribution>(`${base}/contributions`, { amount: 10_000_000 }, { "Idempotency-Key": randomUUID() });
    const [a, b] = await Promise.all([start(ada), start(bola)]);
    await Promise.all([
      deliverSuccess(baseUrl, a.body.paymentId, 10_000_000),
      deliverSuccess(baseUrl, b.body.paymentId, 10_000_000),
    ]);
    expect((await ada!.get<TripDetail>(base)).body.status).toBe("funded");
  });

  it("stops new contributions once funded", async () => {
    const { people: { Ada: ada, Bola: bola }, base } = await fundingTrip();
    await payFor(baseUrl, ada!, base, 10_000_000);
    await payFor(baseUrl, bola!, base, 10_000_000);
    const res = await ada!.post(`${base}/contributions`, {}, { "Idempotency-Key": randomUUID() });
    expect(res.status).toBe(409);
  });
});
