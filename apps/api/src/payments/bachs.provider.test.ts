import { describe, expect, it } from "vitest";
import { BachsProvider } from "./bachs.provider.js";
import { PaymentProviderError } from "./payment-provider.js";

// Unit tests: a fake fetch records the request and returns a canned response. No network.
function fakeFetch(response: Response | Error) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response instanceof Error ? Promise.reject(response) : Promise.resolve(response);
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const input = {
  reference: "8b0c6f1e-0000-4000-8000-000000000001",
  amount: 5_000_000,
  currency: "NGN" as const,
  customerEmail: "bola@example.com",
  successUrl: "http://localhost:3001/paid",
  cancelUrl: "http://localhost:3001/cancelled",
  metadata: { trip_id: "trip-1" },
};

const ok = () =>
  new Response(JSON.stringify({ checkout_id: "chk_123", checkout_url: "https://sandbox-checkout.bachs.io/c/abc" }), {
    status: 201,
  });

describe("BachsProvider.createCheckout", () => {
  it("sends the amount as a decimal string, with our payment id as reference and idempotency key", async () => {
    const { fn, calls } = fakeFetch(ok());
    const checkout = await new BachsProvider("sk_sandbox_test", "https://sandbox-api.bachs.io", "whsec", fn).createCheckout(input);

    expect(checkout).toEqual({ checkoutId: "chk_123", checkoutUrl: "https://sandbox-checkout.bachs.io/c/abc" });
    const [call] = calls;
    expect(call!.url).toBe("https://sandbox-api.bachs.io/v1/checkout-sessions");
    expect(call!.init.headers).toMatchObject({
      Authorization: "Bearer sk_sandbox_test",
      "Idempotency-Key": input.reference,
    });
    expect(JSON.parse(call!.init.body as string)).toMatchObject({
      pricing: { currency: "NGN", amount: "50000.00" },
      reference: input.reference,
      customer: { email: "bola@example.com" },
    });
  });

  it("treats network failures and 5xx/409 as retryable, other refusals as not", async () => {
    const attempt = (response: Response | Error) =>
      new BachsProvider("k", "https://x", "whsec", fakeFetch(response).fn).createCheckout(input).catch((e: unknown) => e);

    for (const [response, retryable] of [
      [new Error("socket hang up"), true],
      [new Response("busy", { status: 503 }), true],
      [new Response("IDEMPOTENCY_IN_PROGRESS", { status: 409 }), true],
      [new Response("bad amount", { status: 400 }), false],
    ] as const) {
      const error = await attempt(response);
      expect(error).toBeInstanceOf(PaymentProviderError);
      expect((error as PaymentProviderError).retryable).toBe(retryable);
    }
  });

  it("refuses a response missing the fields we need", async () => {
    const { fn } = fakeFetch(new Response(JSON.stringify({ checkout_id: "chk_1" }), { status: 201 }));
    await expect(new BachsProvider("k", "https://x", "whsec", fn).createCheckout(input)).rejects.toBeInstanceOf(PaymentProviderError);
  });
});
