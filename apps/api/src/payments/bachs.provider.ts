import { createHmac, timingSafeEqual } from "node:crypto";
import { decimalToKobo, koboToDecimal } from "@trip/shared";
import { z } from "zod";
import {
  type Checkout,
  type CreateCheckoutInput,
  type PaymentEvent,
  type PaymentProvider,
  PaymentProviderError,
  WebhookError,
  type WebhookHeaders,
} from "./payment-provider.js";

// Only the fields we use. Parsing (not trusting) the response means a change on Bachs' side shows
// up as a clear error here, not as `undefined` deep inside our code.
const checkoutResponse = z.object({ checkout_id: z.string(), checkout_url: z.url() });

// Deliveries older (or further in the future) than this are refused: a captured request can't be
// replayed later. Bachs' own examples use 5 minutes.
const SIGNATURE_TOLERANCE_SECONDS = 300;

// The webhook fields we use, per event type (from Bachs' event reference pages). Anything else in
// the payload is ignored, as Bachs asks: new fields may appear without notice.
const envelope = z.object({ id: z.string().min(1), type: z.string().min(1), data: z.unknown() });
const reference = z.string().nullable().optional();
const metadata = z.record(z.string(), z.unknown()).optional();
const collectionSucceeded = z.object({
  charge_id: z.string().nullable().optional(),
  reference,
  status: z.string(),
  amount: z.string(),
  currency: z.string(),
  processing_fee: z.string().nullable().optional(),
  // "customer" when the payer paid the fee on top (then `amount` includes it, and processing_fee
  // may be null); "merchant" when it comes out of what we receive.
  fee_bearer: z.string().nullable().optional(),
  // Only on OVERPAID: what actually arrived.
  received_amount: z.string().optional(),
  metadata,
});
const collectionUnderpaid = z.object({
  charge_id: z.string().nullable().optional(),
  reference,
  amount_paid: z.string(),
  amount_expected: z.string().nullable().optional(),
  currency: z.string(),
  fee_bearer: z.string().nullable().optional(),
  metadata,
});
const referenceOnly = z.object({ reference, metadata });

const header = (headers: WebhookHeaders, name: string) => {
  const value = headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
};

// Our payment id: the checkout reference, or the copy we put in metadata as a fallback.
const ourReference = (data: { reference?: string | null; metadata?: Record<string, unknown> }) => {
  const fromMetadata = data.metadata?.payment_id;
  return data.reference ?? (typeof fromMetadata === "string" ? fromMetadata : null);
};

export class BachsProvider implements PaymentProvider {
  readonly name = "bachs";

  constructor(
    private readonly secretKey: string,
    private readonly baseUrl: string,
    // Signs Bachs' webhook deliveries to us (shown on the endpoint's page in Bachs' dashboard).
    private readonly webhookSecret: string,
    // Injectable so tests can check the exact request without calling Bachs.
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async createCheckout(input: CreateCheckoutInput): Promise<Checkout> {
    let res: Response;
    try {
      res = await this.fetchFn(`${this.baseUrl}/v1/checkout-sessions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.secretKey}`,
          "Content-Type": "application/json",
          // Same key on every retry of this payment: Bachs returns the original checkout.
          "Idempotency-Key": input.reference,
        },
        body: JSON.stringify({
          // Bachs speaks decimal strings ("50000.00"); we convert from kobo only here, at the edge.
          pricing: { currency: input.currency, amount: koboToDecimal(input.amount) },
          customer: input.customerEmail ? { email: input.customerEmail } : undefined,
          reference: input.reference,
          metadata: input.metadata,
          success_url: input.successUrl,
          cancel_url: input.cancelUrl,
          expires_in_minutes: 60,
        }),
        // Don't let a slow provider hang the member's request forever.
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      // Network failure or timeout: Bachs may or may not have created the checkout. Retrying with
      // the same idempotency key is exactly what makes that safe.
      throw new PaymentProviderError(`Bachs unreachable: ${(error as Error).message}`, true);
    }

    if (!res.ok) {
      const body = await res.text();
      // 409 IDEMPOTENCY_IN_PROGRESS: the first attempt is still running. 5xx: their side. Both retryable.
      const retryable = res.status === 409 || res.status >= 500;
      throw new PaymentProviderError(`Bachs ${res.status}: ${body.slice(0, 300)}`, retryable);
    }

    const parsed = checkoutResponse.safeParse(await res.json());
    if (!parsed.success) throw new PaymentProviderError("Bachs returned an unexpected checkout response", false);
    return { checkoutId: parsed.data.checkout_id, checkoutUrl: parsed.data.checkout_url };
  }

  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, now: Date = new Date()): PaymentEvent {
    this.verifySignature(rawBody, headers, now);

    let parsed: z.infer<typeof envelope>;
    try {
      parsed = envelope.parse(JSON.parse(rawBody.toString("utf8")));
    } catch {
      throw new WebhookError("Webhook body isn't a valid event");
    }
    const { id: eventId, type, data } = parsed;

    try {
      switch (type) {
        case "collection.succeeded": {
          const d = collectionSucceeded.parse(data);
          // On OVERPAID, `amount` is what was asked for; `received_amount` is what arrived.
          const arrived = d.status === "OVERPAID" && d.received_amount ? d.received_amount : d.amount;
          return {
            eventId,
            type,
            kind: "payment_succeeded",
            reference: ourReference(d),
            providerPaymentId: d.charge_id ?? null,
            amountPaid: decimalToKobo(arrived),
            currency: d.currency,
            fee: d.processing_fee ? decimalToKobo(d.processing_fee) : null,
            customerPaidFee: d.fee_bearer === "customer",
            // What the payer was asked for: with a customer-paid fee, our amount plus the fee.
            amountCharged: decimalToKobo(d.amount),
          };
        }
        case "collection.underpaid": {
          // Less than asked arrived, but it did arrive: we credit what was paid, and the member
          // still owes the rest of their share as usual.
          const d = collectionUnderpaid.parse(data);
          return {
            eventId,
            type,
            kind: "payment_succeeded",
            reference: ourReference(d),
            providerPaymentId: d.charge_id ?? null,
            amountPaid: decimalToKobo(d.amount_paid),
            currency: d.currency,
            fee: null,
            customerPaidFee: d.fee_bearer === "customer",
            amountCharged: d.amount_expected ? decimalToKobo(d.amount_expected) : null,
          };
        }
        case "collection.failed":
          return { eventId, type, kind: "payment_failed", reference: ourReference(referenceOnly.parse(data)) };
        case "checkout.expired":
          return { eventId, type, kind: "checkout_expired", reference: ourReference(referenceOnly.parse(data)) };
        default:
          return { eventId, type, kind: "ignored" };
      }
    } catch (error) {
      throw new WebhookError(`Webhook ${type} has an unexpected shape: ${(error as Error).message}`);
    }
  }

  // HMAC-SHA256 over "{timestamp}.{raw body}". The V2 header can carry several signatures
  // ("t=...,v1=...,v1=...") while a secret is being rotated; any one matching is enough.
  private verifySignature(rawBody: Buffer, headers: WebhookHeaders, now: Date): void {
    const v2 = header(headers, "X-Bachs-Signature-V2");
    let timestamp = header(headers, "X-Bachs-Timestamp");
    let candidates: string[] = [];
    if (v2) {
      const parts = v2.split(",").map((p) => p.trim());
      timestamp = parts.find((p) => p.startsWith("t="))?.slice(2) ?? timestamp;
      candidates = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
    } else {
      const v1 = header(headers, "X-Bachs-Signature");
      if (v1) candidates = [v1];
    }
    if (!timestamp || candidates.length === 0) throw new WebhookError("Missing webhook signature");

    const sentAt = Number(timestamp);
    if (!Number.isInteger(sentAt) || Math.abs(now.getTime() / 1000 - sentAt) > SIGNATURE_TOLERANCE_SECONDS) {
      throw new WebhookError("Webhook timestamp is missing or too far from now");
    }

    // The RAW bytes: re-serialised JSON could differ in spacing or key order and never match.
    const expected = createHmac("sha256", this.webhookSecret).update(`${timestamp}.`).update(rawBody).digest();
    const matches = candidates.some((candidate) => {
      const given = Buffer.from(candidate, "hex");
      // Constant time, so response timing can't reveal how much of a forged signature was right.
      return given.length === expected.length && timingSafeEqual(given, expected);
    });
    if (!matches) throw new WebhookError("Webhook signature doesn't match");
  }
}
