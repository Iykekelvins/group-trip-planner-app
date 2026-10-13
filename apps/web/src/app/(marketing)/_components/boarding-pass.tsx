import { Plane } from "lucide-react";
import { Stamp } from "@/components/stamp";
import { formatNaira } from "@/lib/format";
import { MEMBERS, MILESTONES, RECEIVED, SHARE, TOTAL, TRIP } from "./example-trip";

// The hero: the example trip as a boarding pass. The friends are the passengers, each stamped with
// where their share stands; the tear-off stub is the trip fund. On phones the stub sits below the
// pass and the tear runs across; from md up it sits on the right and the tear runs down.
// The stub has a fixed size so the notches (cut at --tear) line up with the dashed tear line.

function memberStamp(paid: number, i: number) {
  const delay = 500 + i * 180;
  if (paid >= SHARE)
    return (
      <Stamp tone="success" tilt={-7} animate="load" delay={delay}>
        Paid
      </Stamp>
    );
  if (paid >= SHARE / 2)
    return (
      <Stamp tone="ink" tilt={4} animate="load" delay={delay}>
        ₦{paid / 100_000}k in
      </Stamp>
    );
  return (
    <Stamp tone="warning" tilt={-3} animate="load" delay={delay}>
      Due {MILESTONES[1]!.due}
    </Stamp>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">{label}</dt>
      <dd className="font-mono font-bold">{value}</dd>
    </div>
  );
}

export function BoardingPass() {
  const percent = Math.round((RECEIVED / TOTAL) * 100);
  const deposit = MILESTONES[0]!;

  return (
    <div className="drop-shadow-[0_24px_32px_rgb(22_27_51/0.14)] md:-rotate-[1.2deg]">
      <figure
        aria-label={`Example trip: ${TRIP.from.city} to ${TRIP.to.city}, ${percent}% funded by four friends`}
        className="ticket-h grid grid-cols-1 grid-rows-[auto_15rem] rounded-3xl bg-surface [--tear:calc(100%-15rem)] md:ticket-v md:grid-cols-[1fr_18rem] md:grid-rows-1 md:[--tear:calc(100%-18rem)]"
      >
        {/* The pass */}
        <div className="flex flex-col gap-6 p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3 font-mono text-[0.7rem] tracking-widest text-muted uppercase">
            <span>Boarding pass · Group trip</span>
            <span>{TRIP.code}</span>
          </div>

          <div className="grid grid-cols-[auto_1fr_auto] items-end gap-3 sm:gap-6">
            <div>
              <p className="font-display text-6xl leading-none font-semibold tracking-tight [font-variation-settings:'SOFT'_100] sm:text-8xl">
                {TRIP.from.code}
              </p>
              <p className="mt-1 font-mono text-xs text-muted">{TRIP.from.city}</p>
            </div>
            <div className="mb-8 flex items-center gap-2 text-muted sm:mb-10" aria-hidden="true">
              <span className="h-0 flex-1 border-t-2 border-dashed border-border" />
              <Plane size={22} className="shrink-0 text-accent" />
              <span className="h-0 flex-1 border-t-2 border-dashed border-border" />
            </div>
            <div className="text-right">
              <p className="font-display text-6xl leading-none font-semibold tracking-tight [font-variation-settings:'SOFT'_100] sm:text-8xl">
                {TRIP.to.code}
              </p>
              <p className="mt-1 font-mono text-xs text-muted">{TRIP.to.city}</p>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-4 border-y-2 border-dashed border-border py-4 sm:grid-cols-4">
            <Field label="Departs" value={TRIP.departs} />
            <Field label="Returns" value={TRIP.returns} />
            <Field label="Passengers" value={String(MEMBERS.length).padStart(2, "0")} />
            <Field label="Share each" value={formatNaira(SHARE)} />
          </dl>

          <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2" aria-label="Passengers">
            {MEMBERS.map((m, i) => (
              <li key={m.name} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-full bg-neutral-soft font-mono text-xs font-bold">
                    {m.name.slice(0, 2).toUpperCase()}
                  </span>
                  <span className="font-semibold">{m.name}</span>
                </span>
                {memberStamp(m.paid, i)}
              </li>
            ))}
          </ul>
        </div>

        {/* The stub: the trip fund */}
        <div className="flex flex-col gap-3 border-t-2 border-dashed border-border p-6 sm:px-8 md:border-t-0 md:border-l-2 md:px-6 md:py-8">
          <p className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Trip fund</p>
          <p className="font-mono text-3xl leading-none font-bold tabular-nums">{formatNaira(RECEIVED)}</p>
          <p className="font-mono text-xs text-muted tabular-nums">
            of {formatNaira(TOTAL)} · {percent}%
          </p>
          <div className="relative h-2.5 rounded-full bg-neutral-soft" aria-hidden="true">
            <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
            <span className="absolute -inset-y-1 w-0.5 bg-text" style={{ left: `${deposit.percent}%` }} />
          </div>
          <p className="font-mono text-xs">
            ✓ {deposit.label} reached · next due {MILESTONES[1]!.due}
          </p>
          <div className="barcode mt-auto h-10 text-text opacity-80" aria-hidden="true" />
        </div>
      </figure>
    </div>
  );
}
