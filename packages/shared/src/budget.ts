import { z } from "zod";
import type { Kobo } from "./money.js";

export const BUDGET_CATEGORIES = ["transport", "accommodation", "activities", "food", "other"] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

const budgetItemFields = {
  category: z.enum(BUDGET_CATEGORIES),
  label: z.string().trim().min(1, "What's it for?").max(120),
  // Kobo, and more than zero: a free line item belongs in the itinerary, not the budget.
  amount: z.number().int("Use whole kobo").positive("Must be more than zero").max(Number.MAX_SAFE_INTEGER),
};

export const createBudgetItemSchema = z.object(budgetItemFields);
export type CreateBudgetItem = z.infer<typeof createBudgetItemSchema>;

export const updateBudgetItemSchema = z
  .object(budgetItemFields)
  .partial()
  .refine((fields) => Object.keys(fields).length > 0, "Nothing to update");
export type UpdateBudgetItem = z.infer<typeof updateBudgetItemSchema>;

export type BudgetItem = { id: string; category: BudgetCategory; label: string; amount: Kobo };

// The total is the trip's funding target. Always calculated from the items, never stored,
// so it can't disagree with them.
export type Budget = { items: BudgetItem[]; total: Kobo };
