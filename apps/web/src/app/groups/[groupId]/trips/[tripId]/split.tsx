import { type FundingPlan, type FundingProblem, type Share, splitEqually } from "@trip/shared";
import { formatNaira } from "@/lib/format";
import { SplitForm } from "./split-form";

// The problems that are about the split. (Deadline problems belong with the deadlines.)
function splitProblem(p: FundingProblem): string | null {
  switch (p.code) {
    case "no_budget":
      return "Add the costs to the budget first: the split shares out its total.";
    case "no_participants":
      return "Nobody's going yet.";
    case "custom_split_outdated":
      return "Who's going changed since the amounts were set. Set them again for everyone going.";
    case "custom_split_mismatch":
      return `The amounts come to ${formatNaira(Math.abs(p.difference))} ${p.difference > 0 ? "more" : "less"} than the budget.`;
    default:
      return null;
  }
}

// What the custom amount fields start from: the saved custom amounts (even ones that don't add up
// yet), else the current shares, else an equal split (in the API's order, so the odd kobo land on
// the same people).
function startingShares(plan: FundingPlan, people: { id: string }[]): Share[] {
  if (plan.customShares.length > 0) return plan.customShares;
  if (plan.shares.length > 0) return plan.shares;
  if (people.length === 0) return [];
  return splitEqually(plan.total, people.map((p) => p.id).sort());
}

// Who pays what. Everyone sees the shares; the organiser picks equal or custom while the trip is
// confirmed. Once funding starts the shares are frozen.
export function Split({
  groupId,
  tripId,
  plan,
  people,
  canEdit,
  myId,
}: {
  groupId: string;
  tripId: string;
  plan: FundingPlan;
  people: { id: string; name: string }[];
  canEdit: boolean;
  myId: string;
}) {
  const problems = plan.problems.map(splitProblem).filter((m) => m !== null);
  const startAmounts = Object.fromEntries(startingShares(plan, people).map((s) => [s.userId, s.amount]));

  return (
    <section aria-labelledby="split-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 id="split-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          Who pays what
        </h2>
        <p className="max-w-2xl text-muted">
          {plan.locked
            ? "Fixed when funding started."
            : plan.splitType === "equal"
              ? "The budget split equally between everyone going."
              : "The budget split by custom amounts."}
        </p>
      </div>

      <div className={`grid grid-cols-1 items-start gap-6 ${canEdit ? "lg:grid-cols-2" : ""}`}>
        <div className="flex flex-col gap-3">
          {problems.length > 0 && (
            <ul className="flex flex-col gap-2">
              {problems.map((m) => (
                <li key={m} className="rounded-2xl bg-warning-soft px-4 py-3 text-sm font-medium text-on-warning-soft">
                  {m}
                </li>
              ))}
            </ul>
          )}
          {plan.shares.length > 0 && (
            <ul className="flex max-w-md flex-col divide-y-2 divide-dashed divide-border rounded-3xl border-2 border-border bg-surface px-5 sm:px-6">
              {plan.shares.map((s) => (
                <li key={s.userId} className="flex items-baseline justify-between gap-3 py-3">
                  <span className="font-semibold">{s.userId === myId ? `${s.name} (you)` : s.name}</span>
                  <span className="font-mono tabular-nums">{formatNaira(s.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {canEdit && people.length > 0 && (
          <SplitForm
            groupId={groupId}
            tripId={tripId}
            total={plan.total}
            splitType={plan.splitType}
            people={people}
            startAmounts={startAmounts}
            myId={myId}
          />
        )}
      </div>
    </section>
  );
}
