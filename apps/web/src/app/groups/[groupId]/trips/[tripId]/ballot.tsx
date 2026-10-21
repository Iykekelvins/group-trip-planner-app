import type { TripOption, TripStatus } from "@trip/shared";
import { Stamp } from "@/components/stamp";
import { formatDateRange } from "@/lib/format";
import { AddOptionForm, VoteButton } from "./controls";

export const optionLabel = (o: TripOption) =>
  o.kind === "destination" ? (o.label ?? "") : o.startsOn && o.endsOn ? formatDateRange(o.startsOn, o.endsOn) : "";

// The option(s) with the most votes; none while nobody has voted.
export function leadersOf(options: TripOption[]) {
  const top = Math.max(0, ...options.map((o) => o.voteCount));
  return options.filter((o) => o.voteCount === top && top > 0);
}

// One ballot ("Where to?" or "When?"), like a whiteboard tally: each option with its tally marks
// and who voted (votes are open between friends). The front-runner gets a stamp while voting is on.
export function Ballot({
  groupId,
  tripId,
  status,
  kind,
  title,
  options,
}: {
  groupId: string;
  tripId: string;
  status: TripStatus;
  kind: "destination" | "dates";
  title: string;
  options: TripOption[];
}) {
  const voting = status === "voting";
  const open = status === "idea" || status === "voting"; // options can still be added
  const leaders = leadersOf(options);

  return (
    <section aria-label={title} className="flex flex-col gap-4 rounded-3xl border-2 border-border bg-surface p-5 sm:p-6">
      <h3 className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Ballot · {title}</h3>

      {options.length === 0 ? (
        <p className="text-muted">Nothing suggested yet.</p>
      ) : (
        <ul className="flex flex-col divide-y-2 divide-dashed divide-border">
          {options.map((o) => {
            const label = optionLabel(o);
            const leading = voting && leaders.includes(o);
            return (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-3">
                    <span className="font-display text-2xl font-semibold tracking-tight wrap-anywhere [font-variation-settings:'SOFT'_100]">
                      {label}
                    </span>
                    {leading && (
                      <Stamp tone="accent" tilt={-6}>
                        {leaders.length > 1 ? "Tied" : "Leading"}
                      </Stamp>
                    )}
                  </span>
                  <span className="flex flex-wrap items-baseline gap-x-3 text-sm text-muted">
                    <span className="font-mono tracking-[0.2em] text-text" aria-hidden="true">
                      {"|".repeat(o.voteCount) || "–"}
                    </span>
                    <span>
                      {o.voteCount === 0
                        ? "No votes yet"
                        : `${o.voteCount} ${o.voteCount === 1 ? "vote" : "votes"}: ${o.voters.map((v) => v.name).join(", ")}`}
                    </span>
                  </span>
                </div>
                {voting && (
                  <VoteButton groupId={groupId} tripId={tripId} optionId={o.id} votedByMe={o.votedByMe} label={label} />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {open && <AddOptionForm groupId={groupId} tripId={tripId} kind={kind} />}
    </section>
  );
}
