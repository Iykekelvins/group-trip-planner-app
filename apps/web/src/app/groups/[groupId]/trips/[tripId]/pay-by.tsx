import { type FundingPlan, type FundingProblem, todayIn } from "@trip/shared";
import { formatDay } from "@/lib/format";
import { PayByForm } from "./pay-by-form";

// Deadlines are calendar days where the group lives (as the API counts them).
const GROUP_TIME_ZONE = "Africa/Lagos";

function payByProblem(p: FundingProblem, tripStartsOn: string | null): string | null {
  switch (p.code) {
    case "no_pay_by":
      // Without the trip's dates there's nothing to pick yet: the note below says so instead.
      return tripStartsOn ? "No pay-by date yet." : null;
    case "pay_by_passed":
      return "That date has already passed. Pick a later one.";
    case "pay_by_after_trip_start":
      return `That's after the trip starts. Everything should be paid by ${tripStartsOn ? formatDay(tripStartsOn) : "then"}.`;
    default:
      return null;
  }
}

// A suggestion for the organiser: two weeks before the trip, or the first day if that's sooner.
function suggestedPayBy(tripStartsOn: string | null): string {
  if (!tripStartsOn) return "";
  const twoWeeksBefore = new Date(Date.parse(`${tripStartsOn}T00:00:00Z`) - 14 * 86_400_000).toISOString().slice(0, 10);
  return twoWeeksBefore >= todayIn(GROUP_TIME_ZONE) ? twoWeeksBefore : tripStartsOn;
}

// When the money has to be in: one day. Until then everyone pays what they like, as often as they
// like. (A trip that started funding with several deadlines keeps them, shown as a list.)
export function PayBy({
  groupId,
  tripId,
  plan,
  tripStartsOn,
  canEdit,
}: {
  groupId: string;
  tripId: string;
  plan: FundingPlan;
  tripStartsOn: string | null;
  canEdit: boolean;
}) {
  const problems = plan.problems.map((p) => payByProblem(p, tripStartsOn)).filter((m) => m !== null);
  const older = plan.milestones.length > 1;

  return (
    <section aria-labelledby="pay-by-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h2 id="pay-by-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          Pay by
        </h2>
        <p className="max-w-2xl text-muted">
          Everyone pays their full share by this day. Until then, pay any amount, as often as you like.
        </p>
      </div>

      {plan.payBy && !older && <p className="font-display text-2xl font-semibold">{formatDay(plan.payBy)}</p>}
      {older && (
        <ul className="flex flex-col gap-1">
          {plan.milestones.map((m) => (
            <li key={m.id}>
              <span className="font-semibold">{m.label}</span> <span className="text-muted">· {formatDay(m.dueOn)}</span>
            </li>
          ))}
        </ul>
      )}

      {problems.map((m) => (
        <p key={m} className="max-w-md rounded-2xl bg-warning-soft px-4 py-3 text-sm font-medium text-on-warning-soft">
          {m}
        </p>
      ))}

      {!tripStartsOn && (
        <p className="max-w-md rounded-2xl bg-warning-soft px-4 py-3 text-sm font-medium text-on-warning-soft">
          {canEdit
            ? "Add the trip's dates first (Add the dates, above). The pay-by date has to be before the trip starts."
            : "The pay-by date comes once the trip's dates are set."}
        </p>
      )}

      {canEdit && tripStartsOn && (
        <PayByForm
          groupId={groupId}
          tripId={tripId}
          start={plan.payBy ?? suggestedPayBy(tripStartsOn)}
          min={todayIn(GROUP_TIME_ZONE)}
          max={tripStartsOn}
        />
      )}
    </section>
  );
}
