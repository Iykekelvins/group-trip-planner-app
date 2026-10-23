import type { Refund } from "@trip/shared";
import { formatDate, formatNaira } from "@/lib/format";
import { RefundForm } from "./refund-form";

// Money paid back to members. Everyone sees every refund (like spends); the group's organisers
// record them while the trip holds money. Hidden entirely when there's nothing to show or do.
export function Refunds({
  refunds,
  record,
}: {
  refunds: Refund[];
  record: { groupId: string; tripId: string; people: { id: string; name: string; balance: number }[] } | null;
}) {
  if (refunds.length === 0 && !record) return null;
  return (
    <section aria-labelledby="refunds-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 id="refunds-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          Refunds
        </h2>
        <p className="max-w-2xl text-muted">Money paid back to people: leftovers, someone dropping out, or a cancelled trip.</p>
      </div>

      <div className={`grid grid-cols-1 items-start gap-6 ${record ? "lg:grid-cols-2" : ""}`}>
        {refunds.length === 0 ? (
          <p className="rounded-3xl border-2 border-border bg-surface px-5 py-4 text-muted sm:px-6">No refunds yet.</p>
        ) : (
          <ul className="flex flex-col divide-y-2 divide-dashed divide-border rounded-3xl border-2 border-border bg-surface px-5 sm:px-6">
            {refunds.map((r) => (
              <li key={r.id} className="flex flex-col gap-1 py-3">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold wrap-anywhere">To {r.to.name}</span>
                  <span className="font-mono tabular-nums whitespace-nowrap">−{formatNaira(r.amount)}</span>
                </div>
                <p className="text-sm text-muted wrap-anywhere">
                  {formatDate(r.recordedAt)} · recorded by {r.recordedBy.name}
                  {r.note && <> · {r.note}</>}
                </p>
              </li>
            ))}
          </ul>
        )}

        {record && <RefundForm {...record} />}
      </div>
    </section>
  );
}
