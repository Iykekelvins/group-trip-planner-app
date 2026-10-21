import type { FundingPlan, FundingProblem } from "@trip/shared";
import { formatDay, formatNaira, formatPercent } from "@/lib/format";
import { DeadlinesForm } from "./deadlines-form";

function deadlineProblem(p: FundingProblem, plan: FundingPlan, tripStartsOn: string): string | null {
  const label = (id: string) => plan.milestones.find((m) => m.id === id)?.label ?? "A deadline";
  switch (p.code) {
    case "no_milestones":
      return "No deadlines yet. The last one is when everything has to be paid.";
    case "milestone_in_past":
      return `“${label(p.milestoneId)}” has already passed. Pick a later date.`;
    case "milestone_after_trip_start":
      return `“${label(p.milestoneId)}” is after the trip starts. Everything should be paid by ${formatDay(tripStartsOn)}.`;
    default:
      return null;
  }
}

// When the money is due. Each deadline is a running total of everyone's share ("40% by 1 Nov,
// 100% by 1 Dec"); everyone sees what they owe at each one and what the group should have by then.
export function Deadlines({
  groupId,
  tripId,
  plan,
  tripStartsOn,
  canEdit,
  myId,
}: {
  groupId: string;
  tripId: string;
  plan: FundingPlan;
  tripStartsOn: string;
  canEdit: boolean;
  myId: string;
}) {
  const problems = plan.problems.map((p) => deadlineProblem(p, plan, tripStartsOn)).filter((m) => m !== null);
  const mine = plan.shares.find((s) => s.userId === myId);
  // What each deadline asks of me, and of the whole group, once schedules can be worked out.
  const dueFromMe = (id: string) => mine?.schedule.find((e) => e.milestoneId === id);
  const groupBy = (id: string) =>
    plan.shares.reduce((sum, s) => sum + (s.schedule.find((e) => e.milestoneId === id)?.cumulativeTarget ?? 0), 0);
  const scheduled = plan.shares.some((s) => s.schedule.length > 0);

  // The form starts from the saved deadlines, or one "everything paid" row.
  const start =
    plan.milestones.length > 0
      ? plan.milestones.map((m) => ({ label: m.label, dueOn: m.dueOn, percent: String(m.cumulativeBps / 100) }))
      : [{ label: "Everything paid", dueOn: "", percent: "100" }];

  return (
    <section aria-labelledby="deadlines-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 id="deadlines-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          Deadlines
        </h2>
        <p className="max-w-2xl text-muted">
          {plan.locked
            ? "Fixed when funding started."
            : "Everyone pays their share in steps, by these dates. All of it is due before the trip starts."}
        </p>
      </div>

      <div className={`grid grid-cols-1 items-start gap-6 ${canEdit ? "lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]" : ""}`}>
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
          {plan.milestones.length > 0 && (
            <ol className="flex max-w-md flex-col gap-0 border-l-2 border-dashed border-border pl-5">
              {plan.milestones.map((m) => {
                const due = dueFromMe(m.id);
                return (
                  <li key={m.id} className="relative flex flex-col gap-1 pb-5 last:pb-0">
                    {/* A punched hole on the dashed line: the timeline's marker. */}
                    <span aria-hidden="true" className="absolute top-1.5 -left-[1.6rem] size-3 rounded-full border-2 border-text bg-ground" />
                    <p className="font-mono text-xs tracking-widest text-muted uppercase">
                      {formatDay(m.dueOn)} · {formatPercent(m.cumulativeBps)} paid
                    </p>
                    <p className="font-semibold">{m.label}</p>
                    {scheduled && (
                      <p className="text-sm text-muted">
                        {due && (
                          <>
                            You: <span className="font-mono text-text">{formatNaira(due.instalment)}</span>
                            {due.cumulativeTarget !== due.instalment && <> ({formatNaira(due.cumulativeTarget)} in all)</>}
                            {" · "}
                          </>
                        )}
                        Group: <span className="font-mono text-text">{formatNaira(groupBy(m.id))}</span> by then
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {canEdit && <DeadlinesForm groupId={groupId} tripId={tripId} start={start} />}
      </div>
    </section>
  );
}
