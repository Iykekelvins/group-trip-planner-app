import type { Spend } from "@trip/shared";
import { formatDate, formatNaira } from "@/lib/format";
import { SpendForm } from "./spend-form";

// What the pot has paid for. Everyone in the group sees every spend (and who recorded it); the
// group's organisers record them while the trip holds money.
export function Spending({
  spends,
  record,
}: {
  spends: Spend[];
  record: { groupId: string; tripId: string; held: string; milestones: { id: string; label: string }[] } | null;
}) {
  return (
    <section aria-labelledby="spending-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 id="spending-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          Spending
        </h2>
        <p className="max-w-2xl text-muted">What the group&apos;s money has paid for so far, newest first.</p>
      </div>

      <div className={`grid grid-cols-1 items-start gap-6 ${record ? "lg:grid-cols-2" : ""}`}>
        {spends.length === 0 ? (
          <p className="rounded-3xl border-2 border-border bg-surface px-5 py-4 text-muted sm:px-6">Nothing spent yet.</p>
        ) : (
          <ul className="flex flex-col divide-y-2 divide-dashed divide-border rounded-3xl border-2 border-border bg-surface px-5 sm:px-6">
            {spends.map((s) => (
              <li key={s.id} className="flex flex-col gap-1 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold wrap-anywhere">{s.description}</span>
                  <span className="font-mono tabular-nums whitespace-nowrap">−{formatNaira(s.amount)}</span>
                </div>
                <p className="text-sm text-muted">
                  {formatDate(s.recordedAt)} · recorded by {s.recordedBy.name}
                  {s.milestone && <> · from the {s.milestone.label} money</>}
                </p>
              </li>
            ))}
          </ul>
        )}

        {record && <SpendForm {...record} />}
      </div>
    </section>
  );
}
