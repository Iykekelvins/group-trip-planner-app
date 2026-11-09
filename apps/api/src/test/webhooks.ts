import { createHmac, randomUUID } from "node:crypto";

// Builds a delivery exactly the way Bachs sends one: JSON body, timestamp header, and an
// HMAC-SHA256 signature of "{timestamp}.{body}" with the endpoint's secret.
export function signedDelivery(event: object, secret: string, now: Date = new Date()) {
  const body = JSON.stringify(event);
  const timestamp = String(Math.floor(now.getTime() / 1000));
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return {
    body,
    headers: { "Content-Type": "application/json", "X-Bachs-Timestamp": timestamp, "X-Bachs-Signature": signature },
  };
}

// Event payloads shaped like Bachs' documented examples (only the fields we read, plus a few others).
export const bachsEvents = {
  succeeded: (
    reference: string,
    amount: string,
    opts: { fee?: string | null; status?: string; received?: string; currency?: string; feeBearer?: "merchant" | "customer" } = {},
  ) => ({
    id: `evt_${randomUUID()}`,
    type: "collection.succeeded",
    created_at: new Date().toISOString(),
    organization_id: "acct_test",
    data: {
      charge_id: `ch_${randomUUID()}`,
      checkout_id: `chk_${reference}`,
      reference,
      status: opts.status ?? "SUCCEEDED",
      amount,
      currency: opts.currency ?? "NGN",
      settlement_amount: amount,
      settlement_currency: "NGN",
      processing_fee: opts.fee === undefined ? "150.00" : opts.fee,
      processing_fee_currency: "NGN",
      fee_bearer: opts.feeBearer ?? "merchant",
      ...(opts.received && { received_amount: opts.received, expected_amount: amount }),
      metadata: { payment_id: reference },
    },
  }),
  underpaid: (reference: string, paid: string, expected: string, feeBearer: "merchant" | "customer" = "merchant") => ({
    id: `evt_${randomUUID()}`,
    type: "collection.underpaid",
    data: {
      charge_id: `ch_${randomUUID()}`,
      reference,
      amount_paid: paid,
      amount_expected: expected,
      currency: "NGN",
      status: "UNDERPAID",
      fee_bearer: feeBearer,
      metadata: {},
    },
  }),
  failed: (reference: string) => ({ id: `evt_${randomUUID()}`, type: "collection.failed", data: { reference, metadata: {} } }),
  expired: (reference: string) => ({
    id: `evt_${randomUUID()}`,
    type: "checkout.expired",
    data: { checkout_id: `chk_${reference}`, status: "expired", reference, metadata: {} },
  }),
};
