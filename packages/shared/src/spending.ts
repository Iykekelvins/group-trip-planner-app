import { z } from "zod";
import type { Kobo } from "./money.js";

// The group owner recording money spent on a trip (e.g. a booking). Kobo.
export const recordSpendSchema = z.object({
  amount: z.number().int("Use whole kobo").positive("Must be more than zero").max(Number.MAX_SAFE_INTEGER),
  description: z.string().trim().min(1, "What was it for?").max(200),
  milestoneId: z.uuid().optional(),
});
export type RecordSpend = z.infer<typeof recordSpendSchema>;

export type Spend = {
  id: string;
  amount: Kobo;
  description: string;
  milestone: { id: string; label: string } | null;
  recordedBy: { id: string; name: string };
  recordedAt: string;
};
