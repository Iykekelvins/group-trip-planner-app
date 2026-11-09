import type { Kobo } from "@trip/shared";

// Our own interface to a payment provider. The rest of the app only ever talks to this, so a
// different provider (e.g. Paystack) is one new class, not changes everywhere.
export const PAYMENT_PROVIDER = Symbol("PAYMENT_PROVIDER");

export type CreateCheckoutInput = {
  // Our payment id. Sent as the provider's reference (so every provider payment traces back to our
  // row) and as its idempotency key (so a retried call returns the same checkout, never a second).
  reference: string;
  amount: Kobo;
  currency: "NGN";
  customerEmail: string | null;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
};

export type Checkout = { checkoutId: string; checkoutUrl: string };

// A provider's webhook, translated into what our app cares about. Provider-specific shapes stop here.
export type PaymentEvent = { eventId: string; type: string } & (
  | {
      kind: "payment_succeeded";
      // Our payment id, as we sent it. Null if the provider didn't echo it back.
      reference: string | null;
      providerPaymentId: string | null;
      // What actually arrived, which can differ from what we asked for (bank transfers).
      amountPaid: Kobo;
      currency: string;
      // The provider's cut. Null when the provider hasn't settled on it yet.
      fee: Kobo | null;
      // The payer paid the fee on top of what we asked for (Bachs' "customer pays fee" setting).
      // amountPaid then includes it, and amountCharged (the total the payer was asked for: our
      // amount plus the fee) shows how much of it was fee. Null when the provider didn't say.
      customerPaidFee: boolean;
      amountCharged: Kobo | null;
    }
  | { kind: "payment_failed"; reference: string | null }
  | { kind: "checkout_expired"; reference: string | null }
  // Events we don't act on (subscriptions, payouts...). Acknowledged so the provider stops sending.
  | { kind: "ignored" }
);

export type WebhookHeaders = Record<string, string | string[] | undefined>;

export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: CreateCheckoutInput): Promise<Checkout>;
  // Verifies the delivery really came from the provider, then translates it. Throws WebhookError.
  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, now?: Date): PaymentEvent;
}

// The provider couldn't be reached or refused the request. Safe to retry with the same reference.
export class PaymentProviderError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

// A delivery we must refuse: bad signature, too old, or unreadable. Retrying the same delivery
// won't fix it, so this becomes a 400 (and the provider stops retrying it).
export class WebhookError extends Error {}
