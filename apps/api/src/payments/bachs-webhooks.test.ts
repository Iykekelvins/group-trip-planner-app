import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { bachsEvents, signedDelivery } from "../test/webhooks.js";
import { BachsProvider } from "./bachs.provider.js";
import { WebhookError } from "./payment-provider.js";

// Unit tests for verifying and translating Bachs' webhooks. No database, no HTTP.
const SECRET = "whsec_unit_test";
const bachs = new BachsProvider("sk", "https://x", SECRET);
const lowercase = (headers: Record<string, string>) =>
  Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
const parse = (event: object, opts: { secret?: string; sentAt?: Date; now?: Date } = {}) => {
  const { body, headers } = signedDelivery(event, opts.secret ?? SECRET, opts.sentAt);
  return bachs.parseWebhook(Buffer.from(body), lowercase(headers), opts.now);
};
const refusal = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(WebhookError);
    return (error as Error).message;
  }
  throw new Error("expected the delivery to be refused");
};

describe("signature checks", () => {
  it("accepts a correctly signed delivery", () => {
    expect(parse(bachsEvents.failed("pay_1")).kind).toBe("payment_failed");
  });

  it("refuses a delivery signed with another secret (a forgery)", () => {
    expect(refusal(() => parse(bachsEvents.failed("pay_1"), { secret: "attacker" }))).toMatch(/doesn't match/);
  });

  it("refuses a body changed after signing", () => {
    const { body, headers } = signedDelivery(bachsEvents.succeeded("pay_1", "500.00"), SECRET);
    const tampered = body.replace('"500.00"', '"500000.00"');
    expect(refusal(() => bachs.parseWebhook(Buffer.from(tampered), lowercase(headers)))).toMatch(/doesn't match/);
  });

  it("refuses an old delivery replayed later, and one from the future", () => {
    const sentAt = new Date("2026-10-08T10:00:00Z");
    expect(refusal(() => parse(bachsEvents.failed("p"), { sentAt, now: new Date("2026-10-08T10:06:00Z") }))).toMatch(/too far/);
    expect(refusal(() => parse(bachsEvents.failed("p"), { sentAt, now: new Date("2026-10-08T09:54:00Z") }))).toMatch(/too far/);
    // Within 5 minutes is fine.
    expect(parse(bachsEvents.failed("p"), { sentAt, now: new Date("2026-10-08T10:04:00Z") }).kind).toBe("payment_failed");
  });

  it("refuses an unsigned delivery", () => {
    expect(refusal(() => bachs.parseWebhook(Buffer.from("{}"), {}))).toMatch(/Missing/);
  });

  it("accepts the V2 header with several signatures during a secret rotation", () => {
    const body = JSON.stringify(bachsEvents.failed("pay_1"));
    const t = String(Math.floor(Date.now() / 1000));
    const sign = (secret: string) => createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
    const headers = { "x-bachs-signature-v2": `t=${t},v1=${sign("old_secret")},v1=${sign(SECRET)}` };
    expect(bachs.parseWebhook(Buffer.from(body), headers).kind).toBe("payment_failed");
  });
});

describe("translating events", () => {
  it("credits the full amount of a success, with the fee in kobo", () => {
    expect(parse(bachsEvents.succeeded("pay_1", "50000.00", { fee: "750.00" }))).toMatchObject({
      kind: "payment_succeeded",
      reference: "pay_1",
      amountPaid: 5_000_000,
      fee: 75_000,
      currency: "NGN",
    });
  });

  it("credits what actually arrived on an overpayment", () => {
    const event = bachsEvents.succeeded("pay_1", "50000.00", { status: "OVERPAID", received: "52000.00" });
    expect(parse(event)).toMatchObject({ amountPaid: 5_200_000 });
  });

  it("treats an underpayment as money received, for what was paid", () => {
    expect(parse(bachsEvents.underpaid("pay_1", "30000.00", "50000.00"))).toMatchObject({
      kind: "payment_succeeded",
      amountPaid: 3_000_000,
      fee: null,
    });
  });

  it("says when the payer paid the fee on top, and what they were charged", () => {
    // As Bachs sent it in sandbox: the total charged as `amount`, no processing_fee.
    const event = bachsEvents.succeeded("pay_1", "10150.00", { fee: null, feeBearer: "customer" });
    expect(parse(event)).toMatchObject({ customerPaidFee: true, amountCharged: 1_015_000, amountPaid: 1_015_000, fee: null });
    expect(parse(bachsEvents.underpaid("pay_1", "5000.00", "10150.00", "customer"))).toMatchObject({
      customerPaidFee: true,
      amountCharged: 1_015_000,
      amountPaid: 500_000,
    });
    expect(parse(bachsEvents.succeeded("pay_1", "10000.00"))).toMatchObject({ customerPaidFee: false });
  });

  it("allows a fee that isn't settled yet", () => {
    expect(parse(bachsEvents.succeeded("pay_1", "100.00", { fee: null }))).toMatchObject({ fee: null });
  });

  it("maps failures and expiries, and ignores events we don't act on", () => {
    expect(parse(bachsEvents.expired("pay_1"))).toMatchObject({ kind: "checkout_expired", reference: "pay_1" });
    expect(parse({ id: "evt_1", type: "payout.paid", data: {} })).toMatchObject({ kind: "ignored", type: "payout.paid" });
  });

  it("refuses a known event missing what we need", () => {
    expect(refusal(() => parse({ id: "evt_1", type: "collection.succeeded", data: { reference: "pay_1" } }))).toMatch(
      /unexpected shape/,
    );
  });
});
