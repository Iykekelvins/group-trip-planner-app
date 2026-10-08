// Phase 1 spike: learn the Bachs money flow in sandbox. Throwaway code, deleted before Phase 2.
// Run from this folder: node --env-file=.env bachs.mjs <command> [args]

import { randomUUID } from "node:crypto";

const BASE_URL = (process.env.BACHS_BASE_URL ?? "https://sandbox-api.bachs.io").trim();
const KEY = process.env.BACHS_SECRET_KEY?.trim();

if (!KEY?.startsWith("sk_sandbox_")) {
  console.error("BACHS_SECRET_KEY is missing or is not a sandbox key (sk_sandbox_...). See .env.example.");
  process.exit(1);
}

async function bachs(method, path, body) {
  const headers = { Authorization: `Bearer ${KEY}` };
  if (body) headers["Content-Type"] = "application/json";

  // Bachs replays the stored response for a repeated key, so a retried POST can't charge twice.
  // A real retry must reuse the same key; in the app it will come from our own row id.
  if (method === "POST") {
    headers["Idempotency-Key"] = randomUUID();
    console.log(`Idempotency-Key: ${headers["Idempotency-Key"]}`);
  }

  console.log(`→ ${method} ${path}`);
  const res = await fetch(BASE_URL + path, { method, headers, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  console.log(`← ${res.status}`);
  console.log(JSON.stringify(data, null, 2));
  if (!res.ok) process.exit(1);
  return data;
}

const commands = {
  // A member pays toward a trip. Amounts are decimal strings, e.g. "50000.00".
  checkout: (amount = "50000.00", email = "member@example.com", tripId = "trip_demo") =>
    bachs("POST", "/v1/checkout-sessions", {
      pricing: { currency: "NGN", amount },
      customer: { email },
      metadata: { trip_id: tripId, member_email: email },
      success_url: "https://example.com/paid",
      cancel_url: "https://example.com/cancelled",
    }),

  "checkout-status": (checkoutId) => bachs("GET", `/v1/checkout-sessions/${checkoutId}`),

  balance: () => bachs("GET", "/v1/balances"),
};

const [name, ...args] = process.argv.slice(2);
if (!commands[name]) {
  console.log(`Commands: ${Object.keys(commands).join(", ")}`);
  process.exit(name ? 1 : 0);
}
await commands[name](...args);
