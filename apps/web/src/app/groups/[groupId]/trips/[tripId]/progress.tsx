import { type FundingProgress, MIN_CONTRIBUTION, type MemberProgress } from "@trip/shared";
import { Check } from "lucide-react";
import { formatDay, formatNaira } from "@/lib/format";
import { PayForm } from "./pay-form";

const STATUS: Record<MemberProgress["status"], { label: string; className: string }> = {
  paid: { label: "Paid", className: "bg-success-soft text-on-success-soft" },
  on_track: { label: "On track", className: "bg-neutral-soft text-on-neutral-soft" },
  behind: { label: "Behind", className: "bg-warning-soft text-on-warning-soft" },
};

function StatusChip({ member }: { member: MemberProgress }) {
  const s = STATUS[member.status];
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap ${s.className}`}>
      {s.label}
      {member.status === "behind" && ` ${formatNaira(member.overdue)}`}
    </span>
  );
}

// A bar for "how much of this is in". role=progressbar so screen readers get the numbers too.
function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = max === 0 ? 100 : Math.min(100, Math.floor((value / max) * 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-2.5 overflow-hidden rounded-full bg-neutral-soft"
    >
      <div className="h-full rounded-full bg-accent" style={{ width: `${percent}%` }} />
    </div>
  );
}

// Where the money stands once funding has started, all worked out by the API from the ledger:
// what you owe and by when, everyone in the group, and the pot itself.
// While funding is open, you can pay from here (`pay` is null otherwise, or if you're not going).
// Once the trip stops collecting (funded, under way, over or cancelled), nobody is asked for more.
export function Progress({
  progress,
  myId,
  collecting,
  pay,
}: {
  progress: FundingProgress;
  myId: string;
  collecting: boolean;
  pay: { groupId: string; tripId: string; attemptKey: string } | null;
}) {
  const me = progress.members.find((m) => m.userId === myId);
  // One pay-by date (trips that started funding before that keep their list of deadlines).
  const payBy = progress.milestones.length === 1 ? progress.milestones[0]! : null;
  const paidInFull = progress.members.filter((m) => m.remaining === 0).length;
  const { pot } = progress;

  return (
    <section aria-labelledby="progress-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 id="progress-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          {progress.fullyFunded ? "Fully funded" : "Funding"}
        </h2>
        <p className="max-w-2xl text-muted">
          {formatNaira(pot.received)} of {formatNaira(progress.total)} in so far.
        </p>
        <Bar value={pot.received} max={progress.total} label="Money in, out of the total" />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {/* You: the part of this that's yours to act on. */}
        {me && (
          <div className="flex flex-col gap-4 rounded-3xl border-2 border-primary bg-surface p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-semibold">Your share</h3>
              {(collecting || me.status === "paid") && <StatusChip member={me} />}
            </div>
            <dl className="grid grid-cols-3 gap-3 font-mono text-sm">
              <div>
                <dt className="text-[0.7rem] tracking-widest text-muted uppercase">Share</dt>
                <dd className="tabular-nums">{formatNaira(me.share)}</dd>
              </div>
              <div>
                <dt className="text-[0.7rem] tracking-widest text-muted uppercase">Paid</dt>
                <dd className="tabular-nums">{formatNaira(me.paid)}</dd>
              </div>
              <div>
                <dt className="text-[0.7rem] tracking-widest text-muted uppercase">Left</dt>
                <dd className="tabular-nums">{formatNaira(me.remaining)}</dd>
              </div>
            </dl>
            <Bar value={me.paid} max={me.share} label="Your share paid" />
            {me.nextDue ? (
              collecting && (
                <p className="rounded-2xl bg-accent-soft px-4 py-3 text-on-accent-soft">
                  Pay <strong className="font-mono">{formatNaira(me.nextDue.amount)}</strong> by{" "}
                  <strong>{formatDay(me.nextDue.dueOn)}</strong>, in as many parts as you like.
                </p>
              )
            ) : (
              <p className="flex items-center gap-2 font-semibold text-success">
                <Check size={18} aria-hidden="true" /> You&apos;ve paid your full share.
              </p>
            )}
            {me.refunded > 0 && (
              <p className="text-sm text-muted">
                {formatNaira(me.refunded)} has been paid back to you (see Refunds).
              </p>
            )}
            {pay && me.remaining > 0 && (
              <PayForm
                {...pay}
                next={formatNaira(me.nextDue?.amount ?? me.remaining)}
                min={formatNaira(Math.min(MIN_CONTRIBUTION, me.remaining))}
                max={formatNaira(me.remaining)}
              />
            )}
            {me.overpaid > 0 && (
              <p className="text-sm text-muted">
                You&apos;ve paid {formatNaira(me.overpaid)} more than your share. The organiser can sort it out with you.
              </p>
            )}
          </div>
        )}

        {/* When it's all due, for the whole group. */}
        {payBy ? (
          <div className="flex flex-col gap-2 rounded-3xl border-2 border-border bg-surface p-5 sm:p-6">
            <h3 className="font-semibold">Pay by</h3>
            <p className="font-display text-2xl font-semibold">{formatDay(payBy.dueOn)}</p>
            <p className="text-muted">
              {paidInFull} of {progress.members.length} paid in full
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4 rounded-3xl border-2 border-border bg-surface p-5 sm:p-6">
            <h3 className="font-semibold">Deadlines</h3>
            <ol className="flex flex-col gap-4">
              {progress.milestones.map((m) => (
                <li key={m.milestoneId} className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="font-semibold">
                      {m.label} <span className="font-normal text-muted">· {formatDay(m.dueOn)}</span>
                    </span>
                    <span className="font-mono text-sm tabular-nums">
                      {m.met ? (
                        <span className="inline-flex items-center gap-1 text-success">
                          <Check size={14} aria-hidden="true" /> met
                        </span>
                      ) : (
                        <>
                          {formatNaira(m.paidTowards)} / {formatNaira(m.target)}
                        </>
                      )}
                    </span>
                  </div>
                  <Bar value={m.paidTowards} max={m.target} label={`${m.label}: paid toward it`} />
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        {/* Everyone: open between friends. */}
        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">Everyone</h3>
          <ul className="flex flex-col divide-y-2 divide-dashed divide-border rounded-3xl border-2 border-border bg-surface px-5 sm:px-6">
            {progress.members.map((m) => (
              <li key={m.userId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
                <span className="flex flex-col">
                  <span className="font-semibold">{m.userId === myId ? `${m.name} (you)` : m.name}</span>
                  {m.refunded > 0 && <span className="text-sm text-muted">{formatNaira(m.refunded)} paid back</span>}
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-mono text-sm tabular-nums">
                    {formatNaira(m.paid)} / {formatNaira(m.share)}
                  </span>
                  {(collecting || m.status === "paid") && <StatusChip member={m} />}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* The pot, from the ledger: the money is visible to everyone. */}
        <div className="flex flex-col gap-3">
          <h3 className="font-semibold">The pot</h3>
          <dl className="flex flex-col gap-2 rounded-3xl border-2 border-border bg-surface p-5 font-mono text-sm sm:p-6">
            <div className="flex justify-between gap-3">
              <dt>Received</dt>
              <dd className="tabular-nums">{formatNaira(pot.received)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-muted">
              <dt>Payment fees</dt>
              <dd className="tabular-nums">−{formatNaira(pot.fees)}</dd>
            </div>
            <div className="flex justify-between gap-3 text-muted">
              <dt>Spent on the trip</dt>
              <dd className="tabular-nums">−{formatNaira(pot.spent)}</dd>
            </div>
            {pot.refunded > 0 && (
              <div className="flex justify-between gap-3 text-muted">
                <dt>Refunded</dt>
                <dd className="tabular-nums">−{formatNaira(pot.refunded)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3 border-t-2 border-dashed border-border pt-2 font-bold">
              <dt>Held</dt>
              <dd className="tabular-nums">{formatNaira(pot.held)}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}
