"use client";

import { Plus, X } from "lucide-react";
import { useActionState, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { updateMilestones } from "./actions";
import type { DeadlineRow, DeadlinesState } from "./states";

type Row = DeadlineRow & { key: number };

const blank: DeadlineRow = { label: "", dueOn: "", percent: "" };

// Rows get stable keys (also used in input ids). The counter lives in state, so the first render
// is the same on the server and in the browser (keys 0, 1, 2...).
type Rows = { rows: Row[]; next: number };
const keyed = (rows: DeadlineRow[], from: number): Rows => ({
  rows: rows.map((r, i) => ({ ...r, key: from + i })),
  next: from + rows.length,
});

// The organiser's list of deadlines: what each is for, when, and how much of each share should be
// paid by then, as a running total. Rows can be added and removed; on save they're sorted by date.
export function DeadlinesForm({ groupId, tripId, start }: { groupId: string; tripId: string; start: DeadlineRow[] }) {
  const [state, action, pending] = useActionState(updateMilestones.bind(null, groupId, tripId), {} as DeadlinesState);
  const [{ rows, next }, setRows] = useState(() => keyed(start, 0));

  // After a save attempt, show the rows as the server read them (sorted, blanks dropped), so each
  // error sits under the right row. Updating state during render when the input changes is React's
  // documented alternative to an effect here.
  const [answered, setAnswered] = useState(state);
  if (state !== answered) {
    setAnswered(state);
    if (state.rows) setRows(keyed(state.rows.length > 0 ? state.rows : [blank], next));
  }

  const issue = (i: number, field: string) => state.issues?.[`milestones.${i}.${field}`];

  return (
    <form action={action} className="flex flex-col gap-5 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">Set the deadlines</h3>
        <p className="text-sm text-muted">
          Each one is a running total of everyone&apos;s share: 40 then 100 means 40% by the first date and the rest by
          the second (not 40 then 60). The last must be 100.
        </p>
      </div>

      <ol className="flex flex-col gap-4">
        {rows.map((row, i) => (
          <li key={row.key}>
            <fieldset className="grid grid-cols-1 gap-3 rounded-2xl bg-neutral-soft/60 p-4 sm:grid-cols-[minmax(0,1fr)_10rem_7rem_auto] sm:items-start">
              <legend className="sr-only">Deadline {i + 1}</legend>
              <Field
                id={`deadline-${row.key}-label`}
                label="What for?"
                name="label"
                placeholder={i === 0 ? "Deposit" : "Balance"}
                maxLength={80}
                autoComplete="off"
                defaultValue={row.label}
                errors={issue(i, "label")}
              />
              <Field id={`deadline-${row.key}-dueOn`} label="Due" name="dueOn" type="date" defaultValue={row.dueOn} errors={issue(i, "dueOn")} />
              <Field
                id={`deadline-${row.key}-percent`}
                label="Paid by then (%)"
                name="percent"
                inputMode="decimal"
                placeholder={i === rows.length - 1 ? "100" : "40"}
                autoComplete="off"
                defaultValue={row.percent}
                errors={issue(i, "cumulativeBps")}
              />
              <button
                type="button"
                onClick={() => setRows((rs) => ({ ...rs, rows: rs.rows.filter((r) => r.key !== row.key) }))}
                disabled={rows.length === 1}
                aria-label={`Remove deadline ${i + 1}`}
                className="grid size-10 place-items-center self-end justify-self-end rounded-full text-muted transition-colors hover:bg-danger-soft hover:text-on-danger-soft focus-visible:outline-3 focus-visible:outline-primary disabled:invisible sm:mb-1"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </fieldset>
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={() => setRows((rs) => ({ rows: [...rs.rows, { ...blank, key: rs.next }], next: rs.next + 1 }))}
        disabled={rows.length >= 12}
        className={buttonStyles({ variant: "quiet", size: "sm", className: "self-start" })}
      >
        <Plus size={16} aria-hidden="true" />
        Add a deadline
      </button>

      {(state.issues?.milestones || state.message) && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.issues?.milestones?.join(". ") ?? state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}>
        {pending ? "Saving…" : "Save the deadlines"}
      </button>
    </form>
  );
}
