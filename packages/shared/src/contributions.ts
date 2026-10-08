import { z } from "zod";
import type { Kobo } from "./money.js";

// The smallest payment we start a checkout for (₦100), unless less than that is still owed.
export const MIN_CONTRIBUTION: Kobo = 10_000;

// Leave out `amount` to pay the next milestone's instalment.
export const startContributionSchema = z.object({
  amount: z.number().int("Use whole kobo").positive().max(Number.MAX_SAFE_INTEGER).optional(),
});
export type StartContribution = z.infer<typeof startContributionSchema>;

export const PAYMENT_STATUSES = ["pending", "succeeded", "failed", "expired"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type Contribution = {
  paymentId: string;
  status: PaymentStatus;
  amountRequested: Kobo;
  // Set once the provider confirms what actually arrived (may differ for bank transfers).
  amountPaid: Kobo | null;
  // Where to send the member to pay. Null only if the provider couldn't be reached; retry with
  // the same Idempotency-Key to get it.
  checkoutUrl: string | null;
};
