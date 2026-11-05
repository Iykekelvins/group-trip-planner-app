import type { ItineraryItem } from "@trip/shared";
import { MapPin } from "lucide-react";
import { daysBetween, formatWeekday } from "@/lib/format";
import { AddItineraryForm, RemoveItineraryItem } from "./itinerary-controls";

// The day-by-day plan. Every day of the trip gets a heading, planned or not, so the gaps show.
// Everyone in the group sees it; the organiser and the people going edit it until the trip's over.
export function Itinerary({
  groupId,
  tripId,
  startsOn,
  endsOn,
  items,
  canEdit,
}: {
  groupId: string;
  tripId: string;
  startsOn: string;
  endsOn: string;
  items: ItineraryItem[];
  canEdit: boolean;
}) {
  const days = daysBetween(startsOn, endsOn);
  const byDay = Map.groupBy(items, (item) => item.day); // the API sends them in order within a day

  return (
    <section aria-labelledby="plan-heading" className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h2 id="plan-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          The plan
        </h2>
        <p className="max-w-2xl text-muted">
          {canEdit
            ? "Day by day, as the group agreed in your chat. Only you can change it."
            : "Day by day, as the group agreed. The organiser keeps it up to date."}
        </p>
      </div>

      <div className={`grid grid-cols-1 items-start gap-6 ${canEdit ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]" : ""}`}>
        <ol className="flex flex-col gap-4">
          {days.map((day, i) => {
            const planned = byDay.get(day) ?? [];
            return (
              <li key={day} className="flex flex-col gap-2 rounded-3xl border-2 border-border bg-surface p-5 sm:p-6">
                <h3 className="font-mono text-xs tracking-widest text-muted uppercase">
                  Day {i + 1} · {formatWeekday(day)}
                </h3>
                {planned.length === 0 ? (
                  <p className="text-muted">Nothing planned yet.</p>
                ) : (
                  <ul className="flex flex-col divide-y-2 divide-dashed divide-border">
                    {planned.map((item) => (
                      <li key={item.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-3 first:pt-1 last:pb-0">
                        <span className="w-16 shrink-0 pt-0.5 font-mono text-sm whitespace-nowrap tabular-nums">{item.time ?? "All day"}</span>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="font-semibold wrap-anywhere">{item.title}</span>
                          {item.location && (
                            <span className="flex items-center gap-1.5 text-sm text-muted">
                              <MapPin size={14} className="shrink-0" aria-hidden="true" />
                              <span className="wrap-anywhere">{item.location}</span>
                            </span>
                          )}
                          {item.notes && <p className="text-sm whitespace-pre-line wrap-anywhere text-muted">{item.notes}</p>}
                        </div>
                        {canEdit && <RemoveItineraryItem groupId={groupId} tripId={tripId} itemId={item.id} title={item.title} />}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>

        {canEdit && (
          <div className="lg:sticky lg:top-36">
            <AddItineraryForm
              groupId={groupId}
              tripId={tripId}
              days={days.map((d, i) => ({ value: d, label: `Day ${i + 1} · ${formatWeekday(d)}` }))}
            />
          </div>
        )}
      </div>
    </section>
  );
}
