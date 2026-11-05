import { z } from "zod";
import type { Kobo } from "./money.js";

export const BUDGET_CATEGORIES = ["transport", "accommodation", "activities", "food", "other"] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

// How a cost is priced: "person" is paid by each person going (flights, tickets), "group" is one
// cost shared by everyone going (the villa, a car hire). The app does the multiplying and dividing.
export const BUDGET_PER = ["person", "group"] as const;
export type BudgetPer = (typeof BUDGET_PER)[number];

const budgetItemFields = {
  category: z.enum(BUDGET_CATEGORIES),
  label: z.string().trim().min(1, "What's it for?").max(120),
  // Kobo, and more than zero: a free line item belongs in the itinerary, not the budget.
  amount: z.number().int("Use whole kobo").positive("Must be more than zero").max(Number.MAX_SAFE_INTEGER),
  per: z.enum(BUDGET_PER),
};

// Left out, a line is a whole-group cost (what every line was before "each person" existed).
export const createBudgetItemSchema = z.object({ ...budgetItemFields, per: budgetItemFields.per.default("group") });
export type CreateBudgetItem = z.infer<typeof createBudgetItemSchema>;

export const updateBudgetItemSchema = z
  .object(budgetItemFields)
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, "Nothing to update");
export type UpdateBudgetItem = z.infer<typeof updateBudgetItemSchema>;

export type BudgetItem = { id: string; category: BudgetCategory; label: string; amount: Kobo; per: BudgetPer };

// What the lines come to: whole-group costs, plus each-person costs times the people going.
// The total is the trip's funding target. Always calculated, never stored, so it can't disagree
// with the lines or who's going.
export type Budget = { items: BudgetItem[]; going: number; total: Kobo };

// The sums planFunding and the budget need: whole-group lines and each-person lines.
export function budgetSums(items: readonly { amount: Kobo; per: BudgetPer }[]): { shared: Kobo; each: Kobo } {
  let shared = 0;
  let each = 0;
  for (const item of items) {
    if (item.per === "person") each += item.amount;
    else shared += item.amount;
  }
  return { shared, each };
}

export function budgetTotal(sums: { shared: Kobo; each: Kobo }, going: number): Kobo {
  const total = sums.shared + sums.each * going;
  // Each line is a safe integer, but the total must be too, or it isn't exact.
  if (!Number.isSafeInteger(total)) throw new Error("Budget total is too large to represent exactly");
  return total;
}
