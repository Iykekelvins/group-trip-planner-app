import type { FundingPlan, FundingProblem } from "@trip/shared";
import { Check, CircleAlert } from "lucide-react";
import { formatNaira } from "@/lib/format";
import { StartFundingButton } from "./start-funding";

// Which part of the plan each problem belongs to, so the checklist can point at it.
const PART: Record<FundingProblem["code"], "dates" | "budget" | "split" | "deadlines"> = {
  no_dates: "dates",
  no_budget: "budget",
  no_participants: "split",
  custom_split_mismatch: "split",
  custom_split_outdated: "split",
  no_milestones: "deadlines",
  milestone_in_past: "deadlines",
  milestone_after_trip_start: "deadlines",
};

const PARTS = [
  { part: "dates", label: "Dates", heading: "details-heading" },
  { part: "budget", label: "Budget", heading: "budget-heading" },
  { part: "split", label: "Who pays what", heading: "split-heading" },
  { part: "deadlines", label: "Deadlines", heading: "deadlines-heading" },
] as const;

// The organiser's checklist before collecting money: each part of the plan, ticked or not. Funding
// can start once they're all ready; until then the button isn't offered.
export function FundingReadiness({ groupId, tripId, plan }: { groupId: string; tripId: string; plan: FundingPlan }) {
  const blocked = new Set(plan.problems.map((p) => PART[p.code]));
  const ready = blocked.size === 0;

  return (
    <section aria-labelledby="start-heading" className="flex flex-col gap-5 rounded-3xl border-2 border-primary bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-2">
        <h2 id="start-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          Start funding
        </h2>
        <p className="max-w-2xl text-muted">
          {ready
            ? `The plan is ready. Once you start, everyone can see what they owe and when, and the group collects ${formatNaira(plan.total)}.`
            : "When everything below is ready, you can start collecting money."}
        </p>
      </div>

      <ul className="flex flex-col gap-2">
        {PARTS.map(({ part, label, heading }) => (
          <li key={part} className="flex items-center gap-3">
            {blocked.has(part) ? (
              <>
                <CircleAlert size={20} className="shrink-0 text-warning" aria-hidden="true" />
                <span className="font-semibold">{label}:</span>
                <a href={`#${heading}`} className="text-muted underline underline-offset-4 hover:text-text">
                  needs attention
                </a>
              </>
            ) : (
              <>
                <Check size={20} className="shrink-0 text-success" aria-hidden="true" />
                <span className="font-semibold">{label}:</span>
                <span className="text-muted">ready</span>
              </>
            )}
          </li>
        ))}
      </ul>

      <StartFundingButton groupId={groupId} tripId={tripId} total={formatNaira(plan.total)} ready={ready} />
    </section>
  );
}
