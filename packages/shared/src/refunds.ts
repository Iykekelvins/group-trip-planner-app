import { z } from "zod";
import type { Kobo } from "./money.js";

// The group owner recording money paid back to a member (by bank transfer, outside the app), so
// the ledger matches what actually happened: a trip being cancelled, someone dropping out, or an
// overpayment. Kobo.
export const recordRefundSchema = z.object({
  userId: z.uuid("Pick who was paid back"),
  amount: z.number().int("Use whole kobo").positive("Must be more than zero").max(Number.MAX_SAFE_INTEGER),
  note: z.string().trim().max(200).optional(),
});
export type RecordRefund = z.infer<typeof recordRefundSchema>;

export type Refund = {
  id: string;
  amount: Kobo;
  to: { id: string; name: string };
  note: string | null;
  recordedBy: { id: string; name: string };
  recordedAt: string;
};
