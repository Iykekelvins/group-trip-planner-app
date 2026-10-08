import { koboToDecimal } from "@trip/shared";
import { z } from "zod";
import { type Checkout, type CreateCheckoutInput, type PaymentProvider, PaymentProviderError } from "./payment-provider.js";

// Only the fields we use. Parsing (not trusting) the response means a change on Bachs' side shows
// up as a clear error here, not as `undefined` deep inside our code.
const checkoutResponse = z.object({ checkout_id: z.string(), checkout_url: z.url() });

export class BachsProvider implements PaymentProvider {
  readonly name = "bachs";

  constructor(
    private readonly secretKey: string,
    private readonly baseUrl: string,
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
}
