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

export interface PaymentProvider {
  readonly name: string;
  createCheckout(input: CreateCheckoutInput): Promise<Checkout>;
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
