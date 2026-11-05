import type { Budget as BudgetData, TripStatus } from "@trip/shared";
import { formatNaira } from "@/lib/format";
import { AddBudgetItemForm, RemoveBudgetItem } from "./budget-controls";
import { BUDGET_CATEGORY_LABEL } from "./budget-labels";

const PLANNING: TripStatus[] = ["planning"];

function note(status: TripStatus, canEdit: boolean) {
  if (status === "cancelled") return "What the trip would have cost.";
  if (!PLANNING.includes(status)) return "Fixed when funding started: this is what the group is raising.";
  if (canEdit) return "Add each cost as you found it, for each person or the whole group. The total follows who's going.";
  return "What the trip will cost. The organiser keeps it up to date until funding starts.";
}

// What the trip will cost, as a till receipt: one line per cost (each person's, or the whole
// group's), then the total for everyone going, which is what the group raises. Everyone sees it; the organiser edits it until funding starts, then it's fixed.
export function Budget({
  groupId,
  tripId,
  status,
  isOrganiser,
  budget,
}: {
  groupId: string;
  tripId: string;
  status: TripStatus;
  isOrganiser: boolean;
  budget: BudgetData;
}) {
  const planning = PLANNING.includes(status);
  const canEdit = isOrganiser && planning;
  const rule = <hr className="border-t-2 border-dashed border-border" />;

  return (
    <section aria-labelledby="budget-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 id="budget-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          Budget
        </h2>
        <p className="max-w-2xl text-muted">{note(status, canEdit)}</p>
      </div>

      <div className={`grid grid-cols-1 items-start gap-6 ${canEdit ? "lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]" : ""}`}>
        <div className="w-full max-w-md drop-shadow-[0_18px_24px_rgb(22_27_51/0.1)]">
          <div className="zigzag-bottom flex flex-col gap-3 bg-surface px-5 pt-6 pb-10 font-mono text-sm sm:px-6">
            <p className="text-center font-bold tracking-widest uppercase">Trip budget</p>
            {rule}
            {budget.items.length === 0 ? (
              <p className="py-2 text-center text-muted">Nothing on it yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {budget.items.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[0.7rem] tracking-widest text-muted uppercase">{BUDGET_CATEGORY_LABEL[item.category]}</span>
                      <span className="font-sans font-semibold wrap-anywhere">{item.label}</span>
                    </span>
                    <span className="tabular-nums">
                      {formatNaira(item.amount)}
                      {item.per === "person" && <span className="text-muted"> each</span>}
                    </span>
                    {canEdit && <RemoveBudgetItem groupId={groupId} tripId={tripId} itemId={item.id} label={item.label} />}
                  </li>
                ))}
              </ul>
            )}
            {rule}
            <p className="flex items-baseline justify-between gap-3 text-base font-bold">
              <span>Total</span>
              <span className="tabular-nums">{formatNaira(budget.total)}</span>
            </p>
            <p className="text-xs text-muted">
              For {budget.going} {budget.going === 1 ? "person" : "people"} going
              {budget.items.some((i) => i.per === "person") && ": each-person costs are counted once for everyone"}
            </p>
          </div>
        </div>

        {canEdit && <AddBudgetItemForm groupId={groupId} tripId={tripId} />}
      </div>
    </section>
  );
}
