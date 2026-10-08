import { randomUUID } from "node:crypto";
import type { Contribution } from "@trip/shared";
import { decimalToKobo, koboToDecimal } from "@trip/shared";
import { env } from "../env.js";
import type { TestUser } from "./client.js";
import { bachsEvents, signedDelivery } from "./webhooks.js";

// A payment made end to end, as in real life: the member starts a contribution through the API,
// then "Bachs" sends a signed collection.succeeded webhook for it. Returns the webhook's status.
export async function payFor(baseUrl: string, user: TestUser, base: string, amount: number, fee = "0.00") {
  const { body } = await user.post<Contribution>(`${base}/contributions`, { amount }, { "Idempotency-Key": randomUUID() });
  return deliverSuccess(baseUrl, body.paymentId, amount, fee);
}

export async function deliverSuccess(baseUrl: string, paymentId: string, amount: number, fee = "0.00") {
  const event = bachsEvents.succeeded(paymentId, koboToDecimal(amount), { fee: decimalToKobo(fee) > 0 ? fee : null });
  const { body, headers } = signedDelivery(event, env.BACHS_WEBHOOK_SECRET!);
  const res = await fetch(`${baseUrl}/webhooks/bachs`, { method: "POST", headers, body });
  return res.status;
}
