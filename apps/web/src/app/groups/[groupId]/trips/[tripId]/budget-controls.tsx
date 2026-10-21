"use client";

import { BUDGET_CATEGORIES } from "@trip/shared";
import { Plus, X } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { addBudgetItem, removeBudgetItem } from "./actions";
import { BUDGET_CATEGORY_LABEL } from "./budget-labels";
import type { ActionResult, BudgetItemState } from "./states";

// A new line on the budget: what kind of cost, what it's for, how much (typed in naira).
export function AddBudgetItemForm({ groupId, tripId }: { groupId: string; tripId: string }) {
  const [state, action, pending] = useActionState(addBudgetItem.bind(null, groupId, tripId), {} as BudgetItemState);
  const v = state.values ?? {};

  return (
    <form action={action} className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6">
      <h3 className="font-semibold">Add to the budget</h3>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="budget-category" className="text-sm font-semibold">
          Kind of cost
        </label>
        {/* Same look as Field's input; text-base stops iOS Safari zooming in. */}
        {/* Keyed on the value so it keeps the last kind after the form resets (see the plan's day picker). */}
        <select
          key={v.category ?? "transport"}
          id="budget-category"
          name="category"
          defaultValue={v.category ?? "transport"}
          className="h-12 rounded-xl border border-border bg-surface px-3 text-base text-text outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-3 focus:ring-primary-soft"
        >
          {BUDGET_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {BUDGET_CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
      </div>
      <Field
        id="budget-label"
        label="What for?"
        name="label"
        placeholder="Return flights"
        maxLength={120}
        required
        autoComplete="off"
        defaultValue={v.label}
        errors={state.issues?.label}
      />
      <Field
        id="budget-amount"
        label="How much in total (₦)"
        hint="For the whole group, not each person."
        name="amount"
        inputMode="decimal"
        placeholder="720,000"
        required
        autoComplete="off"
        defaultValue={v.amount}
        errors={state.issues?.amount}
      />
      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
      <p role="status" className="sr-only">
        {state.added ? "Added to the budget" : ""}
      </p>
      <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}>
        <Plus size={16} aria-hidden="true" />
        {pending ? "Adding…" : "Add to the budget"}
      </button>
    </form>
  );
}

// Takes a line off. No "are you sure?": it's quick to add back.
export function RemoveBudgetItem({ groupId, tripId, itemId, label }: { groupId: string; tripId: string; itemId: string; label: string }) {
  const [state, action, pending] = useActionState(removeBudgetItem.bind(null, groupId, tripId, itemId), {} as ActionResult);
  return (
    <form action={action} className="contents">
      <button
        type="submit"
        disabled={pending}
        aria-label={`Remove ${label} from the budget`}
        className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-danger-soft hover:text-on-danger-soft focus-visible:outline-3 focus-visible:outline-primary disabled:opacity-50"
      >
        <X size={16} aria-hidden="true" />
      </button>
      {state.message && (
        <span role="alert" className="basis-full text-xs font-medium text-danger">
          {state.message}
        </span>
      )}
    </form>
  );
}
