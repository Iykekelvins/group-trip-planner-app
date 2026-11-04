"use client";

import { type FormEvent, useActionState, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { formatNaira } from "@/lib/format";
import { nairaInputToKobo } from "@/lib/naira-input";
import { updateSplit } from "./actions";
import type { SplitState } from "./states";

// Kobo -> what goes in an amount field ("250,000.50"), so starting amounts look like typed ones.
const asTyped = (kobo: number) => (kobo / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });

// Sums the amounts as they're typed. null: something typed isn't an amount yet.
function sumOf(form: HTMLFormElement): number | null {
  let sum = 0;
  for (const input of form.querySelectorAll<HTMLInputElement>('input[name^="share:"]')) {
    const amount = nairaInputToKobo(input.value);
    if ("error" in amount) return null;
    sum += amount.kobo ?? 0;
  }
  return sum;
}

// Equal shares need nothing from the organiser. This is for the exceptions (someone skips an
// activity, a couple shares a room): an amount per person, starting from the current shares, with
// a running total against the budget as they type. Folded away under one link (a native
// <details>) until it's needed; open while custom amounts are in use.
export function SplitForm({
  groupId,
  tripId,
  total,
  custom,
  people,
  startAmounts,
  myId,
}: {
  groupId: string;
  tripId: string;
  total: number;
  custom: boolean; // custom amounts are in use now
  people: { id: string; name: string }[];
  startAmounts: Record<string, number>; // kobo per person, to fill the fields with
  myId: string;
}) {
  const [state, action, pending] = useActionState(updateSplit.bind(null, groupId, tripId), {} as SplitState);
  const typed = (id: string) => state.values?.amounts[id] ?? (startAmounts[id] === undefined ? "" : asTyped(startAmounts[id]));
  // Only the people with a field count (saved amounts can include someone who's since dropped out).
  const [sum, setSum] = useState<number | null>(() => people.reduce((a, p) => a + (startAmounts[p.id] ?? 0), 0));
  const gap = sum === null ? null : sum - total;

  return (
    <details open={custom || Boolean(state.values)} className="group rounded-3xl border-2 border-dashed border-border">
      <summary className="flex min-h-14 cursor-pointer list-none items-center rounded-3xl px-5 py-4 font-semibold transition-colors hover:text-on-accent-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-6">
        {custom ? "Change the amounts" : "Someone paying a different amount?"}
      </summary>
      <form
        action={action}
        onInput={(e: FormEvent<HTMLFormElement>) => setSum(sumOf(e.currentTarget))}
        className="flex flex-col gap-4 px-5 pb-5 sm:px-6 sm:pb-6"
      >
        <input type="hidden" name="type" value="custom" />
        <p className="text-sm text-muted">
          Set what each person pays. Together it should come to the budget, {formatNaira(total)}.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {people.map((p) => (
            <Field
              key={p.id}
              id={`share-${p.id}`}
              label={p.id === myId ? `${p.name} (you)` : p.name}
              name={`share:${p.id}`}
              inputMode="decimal"
              autoComplete="off"
              defaultValue={typed(p.id)}
              errors={state.issues?.[p.id]}
            />
          ))}
        </div>
        <p role="status" className="font-mono text-sm">
          {gap === null ? (
            <span className="text-muted">Check the amounts</span>
          ) : gap === 0 ? (
            <span className="text-success">Adds up to the budget</span>
          ) : gap < 0 ? (
            <span className="text-danger">{formatNaira(-gap)} left to share out</span>
          ) : (
            <span className="text-danger">{formatNaira(gap)} more than the budget</span>
          )}
        </p>
        {state.message && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
            {state.message}
          </p>
        )}
        <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}>
          {pending ? "Saving…" : "Save these amounts"}
        </button>
      </form>
    </details>
  );
}

// Back to equal shares, from custom amounts.
export function SplitEquallyAgain({ groupId, tripId }: { groupId: string; tripId: string }) {
  const [state, action, pending] = useActionState(updateSplit.bind(null, groupId, tripId), {} as SplitState);
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="type" value="equal" />
      <button type="submit" disabled={pending} className={buttonStyles({ variant: "quiet", size: "sm", className: "self-start" })}>
        {pending ? "Saving…" : "Split equally again"}
      </button>
      {state.message && (
        <p role="alert" className="text-sm font-medium text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}
