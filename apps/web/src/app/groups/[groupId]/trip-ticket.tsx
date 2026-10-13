import type { TripSummary } from "@trip/shared";
import { CalendarDays, MapPin } from "lucide-react";
import { Stamp } from "@/components/stamp";
import { formatDateRange } from "@/lib/format";
import { TRIP_STATUS } from "@/lib/trip-status";

// A trip in the group's list: where and when (firm once confirmed, rough while it's an idea),
// stamped with where it is in its life; who organises it on the stub below the tear.
export function TripTicket({ trip, myId }: { trip: TripSummary; myId: string }) {
  const status = TRIP_STATUS[trip.status];
  const when = trip.startsOn && trip.endsOn ? formatDateRange(trip.startsOn, trip.endsOn) : trip.roughDates;

  return (
    <article className="drop-shadow-[0_12px_18px_rgb(22_27_51/0.08)]">
      <div className="ticket-h grid grid-rows-[auto_3.25rem] rounded-3xl bg-surface [--tear:calc(100%-3.25rem)]">
        <div className="flex flex-col gap-3 p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-display text-2xl leading-tight font-semibold tracking-tight break-words [font-variation-settings:'SOFT'_100]">
              {trip.title}
            </h3>
            <Stamp tone={status.tone} tilt={-4} className="mt-1 shrink-0">
              {status.label}
            </Stamp>
          </div>
          <dl className="flex flex-col gap-1.5 text-sm">
            <div className="flex items-center gap-2">
              <dt>
                <MapPin size={16} className="text-muted" aria-label="Where" />
              </dt>
              <dd className={trip.destination ? "" : "text-muted"}>{trip.destination ?? "Destination to be decided"}</dd>
            </div>
            <div className="flex items-center gap-2">
              <dt>
                <CalendarDays size={16} className="text-muted" aria-label="When" />
              </dt>
              <dd className={when ? "" : "text-muted"}>{when ?? "Dates to be decided"}</dd>
            </div>
          </dl>
        </div>
        <p className="flex items-center border-t-2 border-dashed border-border px-5 font-mono text-xs tracking-widest text-muted uppercase sm:px-6">
          Organised by {trip.organiser.id === myId ? "you" : trip.organiser.name}
        </p>
      </div>
    </article>
  );
}
