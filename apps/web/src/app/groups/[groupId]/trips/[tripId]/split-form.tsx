"use client";

import type { SplitType } from "@trip/shared";
import { type FormEvent, useActionState, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { formatNaira } from "@/lib/format";
import { nairaInputToKobo } from "@/lib/naira-input";
import { updateSplit } from "./actions";
import type { SplitState } from "./states";

// Kobo -> what goes in an amount field ("250,000.50"), so starting amounts look like typed ones.
const asTyped = (kobo: number) => (kobo / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 });

// Sums the custom amounts as they're typed. null: something typed isn't an amount yet.
function sumOf(form: HTMLFormElement): number | null {
  let sum = 0;
  for (const input of form.querySelectorAll<HTMLInputElement>('input[name^="share:"]')) {
    const amount = nairaInputToKobo(input.value);
    if ("error" in amount) return null;
    sum += amount.kobo ?? 0;
  }
  return sum;
}

// Equal, or an amount per person. The choice is two radio buttons; CSS shows the amount fields
// when Custom is picked, so it works before JavaScript loads (only the running total needs it).
export function SplitForm({
  groupId,
  tripId,
  total,
  splitType,
  people,
  startAmounts,
  myId,
}: {
  groupId: string;
  tripId: string;
  total: number;
  splitType: SplitType;
  people: { id: string; name: string }[];
  startAmounts: Record<string, number>; // kobo per person, to fill the custom fields with
  myId: string;
}) {
  const [state, action, pending] = useActionState(updateSplit.bind(null, groupId, tripId), {} as SplitState);
  const type = state.values?.type ?? splitType;
  const typed = (id: string) => state.values?.amounts[id] ?? (startAmounts[id] === undefined ? "" : asTyped(startAmounts[id]));
  // Only the people with a field count (saved amounts can include someone who's since dropped out).
  const [sum, setSum] = useState<number | null>(() => people.reduce((a, p) => a + (startAmounts[p.id] ?? 0), 0));
  const gap = sum === null ? null : sum - total;

  return (
    <form
      action={action}
      onInput={(e: FormEvent<HTMLFormElement>) => setSum(sumOf(e.currentTarget))}
      className="group/split flex flex-col gap-5 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">How to split it</legend>
        <div className="flex flex-wrap gap-2">
          {(["equal", "custom"] as const).map((t) => (
            <label
              key={t}
              className="flex min-h-11 cursor-pointer items-center rounded-full border-2 border-border px-4 py-1.5 font-semibold transition-colors has-checked:border-primary has-checked:bg-primary has-checked:text-on-primary has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
            >
              <input type="radio" id={`split-${t}`} name="type" value={t} defaultChecked={type === t} className="sr-only" />
              {t === "equal" ? "Equally" : "Custom amounts"}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="hidden flex-col gap-4 group-has-[#split-custom:checked]/split:flex">
        <p className="text-sm text-muted">
          Each person&apos;s share in naira. Together they should come to the budget total, {formatNaira(total)}.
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
            <span className="text-muted">Adds up to: check the amounts</span>
          ) : gap === 0 ? (
            <span className="text-success">Adds up to {formatNaira(sum!)}: exactly the budget</span>
          ) : (
            <span className="text-danger">
              Adds up to {formatNaira(sum!)}: {formatNaira(Math.abs(gap))} {gap < 0 ? "short" : "over"}
            </span>
          )}
        </p>
      </div>

      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}>
        {pending ? "Saving…" : "Save the split"}
      </button>
    </form>
  );
}
