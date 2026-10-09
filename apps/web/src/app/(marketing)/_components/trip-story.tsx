import type { CSSProperties } from "react";
import { Stamp } from "@/components/stamp";
import { formatNaira } from "@/lib/format";
import { BUDGET, MEMBERS, MILESTONES, RECEIVED, SHARE, SPENT, TOTAL, TRIP } from "./example-trip";

// The props for the landing page's story: each feature shown as the thing it replaces.

const label = "font-mono text-[0.7rem] tracking-widest text-muted uppercase";
/** Stagger position for the scroll-in motion (data-reveal, see globals.css). */
const at = (i: number) => ({ "--i": i }) as CSSProperties;

/** 01: where every trip starts. */
export function GroupChat() {
  const messages = [
    { from: "Ada", text: "December trip? For real this time." },
    { from: "Bola", text: "Zanzibar. I've been saying it since March.", mine: true },
    { from: "Chidi", text: "I'm in. If we actually save for it this time." },
  ];
  return (
    <div className="flex flex-col gap-3 rounded-3xl border-2 border-border bg-surface p-5 sm:p-6">
      <p className={label}>Group chat · 4 people</p>
      {/* Messages pop in one after another, growing from their bubble's tail. */}
      {messages.map((m, i) => (
        <div
          key={m.text}
          style={at(i + 1)}
          data-reveal="pop"
          className={`flex max-w-[85%] flex-col gap-1 ${m.mine ? "origin-bottom-right items-end self-end" : "origin-bottom-left self-start"}`}
        >
          <span className="font-mono text-[0.7rem] text-muted">{m.from}</span>
          <p
            className={`rounded-2xl px-4 py-2.5 ${m.mine ? "rounded-br-sm bg-primary text-on-primary" : "rounded-bl-sm bg-neutral-soft text-on-neutral-soft"}`}
          >
            {m.text}
          </p>
        </div>
      ))}
      <p data-reveal="pop" style={at(4)} className="mt-2 self-center rounded-full border-2 border-dashed border-border px-4 py-1.5 text-center font-mono text-xs text-muted">
        Ada started “{TRIP.name}” and shared an invite link
      </p>
    </div>
  );
}

/** 02: the vote. Tally marks, like a whiteboard. */
export function Ballot() {
  const rounds = [
    {
      question: "Where to?",
      options: [
        { name: TRIP.to.city, votes: 3, chosen: true },
        { name: "Cape Coast", votes: 1 },
      ],
    },
    {
      question: "When?",
      options: [
        { name: `${TRIP.departs} – ${TRIP.returns}`, votes: 4, chosen: true },
        { name: "8 – 14 Jan", votes: 0 },
      ],
    },
  ];
  return (
    <div className="flex flex-col gap-5 rounded-3xl border-2 border-border bg-surface p-5 sm:p-6">
      {rounds.map((round) => (
        <div key={round.question} className="flex flex-col gap-2">
          <p className={label}>Ballot · {round.question}</p>
          <ul className="flex flex-col divide-y-2 divide-dashed divide-border">
            {round.options.map((o, i) => (
              <li key={o.name} style={at(i + 1)} data-reveal="rise" className="flex items-center justify-between gap-3 py-3">
                <span className={`font-display text-2xl ${o.chosen ? "font-semibold" : "text-muted line-through decoration-2"}`}>
                  {o.name}
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-mono text-lg tracking-[0.2em]" aria-label={`${o.votes} votes`}>
                    {"|".repeat(o.votes) || "–"}
                  </span>
                  {o.chosen && (
                    <Stamp tone="accent" tilt={-8} animate="view">
                      Chosen
                    </Stamp>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** 03: the plan. Days as a strip of tickets, then the budget that sets everyone's share. */
export function Itinerary() {
  const days = [
    { day: "Day 1", date: TRIP.departs, plan: "Land in Stone Town. Sunset at Forodhani Gardens." },
    { day: "Day 2", date: "19 Dec", plan: "Prison Island, then the spice farms." },
    { day: "Day 3", date: "20 Dec", plan: "North to Nungwi. Nothing but beach." },
  ];
  return (
    <div className="flex flex-col gap-4">
      <ol className="flex flex-col">
        {days.map((d, i) => (
          // Dealt in like tickets onto a pile.
          <li
            key={d.day}
            style={at(i + 1)}
            data-reveal="deal"
            className={`ticket-v flex gap-4 bg-surface p-4 [--tear:6.5rem] ${i === 0 ? "rounded-t-2xl" : "border-t-2 border-dashed border-border"} ${i === days.length - 1 ? "rounded-b-2xl" : ""}`}
          >
            <div className="flex w-[4.5rem] shrink-0 flex-col">
              <span className="font-mono text-xs font-bold uppercase">{d.day}</span>
              <span className="font-mono text-xs text-muted">{d.date}</span>
            </div>
            <p className="border-l-2 border-dashed border-border pl-4">{d.plan}</p>
          </li>
        ))}
      </ol>
      <div data-reveal="rise" style={at(4)} className="flex flex-col gap-2 rounded-2xl border-2 border-border bg-surface p-4 font-mono text-sm">
        <p className={label}>Budget</p>
        {BUDGET.map((b) => (
          <p key={b.label} className="flex justify-between gap-2">
            <span>{b.label}</span>
            <span className="tabular-nums">{formatNaira(b.amount)}</span>
          </p>
        ))}
        <p className="flex justify-between gap-2 border-t-2 border-dashed border-border pt-2 font-bold">
          <span>Total</span>
          <span className="tabular-nums">{formatNaira(TOTAL)}</span>
        </p>
        <p className="text-xs text-muted">
          = {MEMBERS.length} × {formatNaira(SHARE)} each
        </p>
      </div>
    </div>
  );
}

/** 04: the money. A till receipt that prints line by line; every line is permanent. */
export function Receipt() {
  const rule = <hr className="border-t-2 border-dashed border-border" />;
  return (
    <div className="mx-auto w-full max-w-sm drop-shadow-[0_18px_24px_rgb(22_27_51/0.12)]">
      <div className="zigzag-bottom bg-surface px-6 pt-6 pb-10 font-mono text-sm">
        <div data-reveal="print" className="flex flex-col gap-2">
          <p className="text-center font-bold tracking-widest uppercase">Trip fund</p>
          <p className="text-center text-xs text-muted">{TRIP.name}</p>
          {rule}
          <p className="flex justify-between">
            <span>Split equally</span>
            <span>
              {MEMBERS.length} × {formatNaira(SHARE)}
            </span>
          </p>
          {MILESTONES.map((m) => (
            <p key={m.label} className="flex justify-between">
              <span>
                {m.label} {m.percent < 100 ? `${m.percent}%` : ""}
              </span>
              <span>due {m.due}</span>
            </p>
          ))}
          {rule}
          {MEMBERS.map((m) => (
            <p key={m.name} className="flex items-center justify-between gap-2">
              <span className="w-14 uppercase">{m.name}</span>
              <span className="flex-1 text-right tabular-nums">{formatNaira(m.paid)}</span>
              <span className={`w-12 text-right text-xs font-bold ${m.paid >= SHARE ? "text-success" : "text-muted"}`}>
                {m.paid >= SHARE ? "PAID" : `${Math.round((m.paid / SHARE) * 100)}%`}
              </span>
            </p>
          ))}
          {rule}
          <p className="flex justify-between">
            <span>In</span>
            <span className="tabular-nums">{formatNaira(RECEIVED)}</span>
          </p>
          <p className="flex justify-between gap-2">
            <span>Spent · {SPENT.label}</span>
            <span className="tabular-nums">−{formatNaira(SPENT.amount)}</span>
          </p>
          <p className="flex justify-between text-base font-bold">
            <span>Held</span>
            <span className="tabular-nums">{formatNaira(RECEIVED - SPENT.amount)}</span>
          </p>
          {rule}
          <p className="text-center text-xs text-muted">* Every line is permanent *</p>
        </div>
      </div>
    </div>
  );
}
