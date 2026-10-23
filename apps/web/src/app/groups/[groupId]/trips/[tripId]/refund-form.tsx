"use client";

import { Undo2 } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { formatNaira } from "@/lib/format";
import { nairaInputToKobo } from "@/lib/naira-input";
import { recordRefund } from "./actions";
import type { RefundState } from "./states";

// The group owner records money they've sent back to someone. Like a spend it's permanent, so
// "Record" first checks the fields and asks, in place, naming who and how much.
export function RefundForm({
  groupId,
  tripId,
  people,
}: {
  groupId: string;
  tripId: string;
  people: { id: string; name: string; balance: number }[]; // only people with money in the trip
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [confirming, setConfirming] = useState<{ userId: string; name: string; amount: string } | null>(null);
  const [state, action, pending] = useActionState(async (prev: RefundState, form: FormData) => {
    const result = await recordRefund(groupId, tripId, prev, form);
    setConfirming(null);
    return result;
  }, {});
  const v = state.values ?? { userId: people[0]?.id ?? "", amount: "", note: "" };

  const ask = () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return;
    const data = new FormData(form);
    const typed = nairaInputToKobo(String(data.get("amount")));
    const amount = "kobo" in typed && typed.kobo !== null ? formatNaira(typed.kobo) : String(data.get("amount"));
    const userId = String(data.get("userId"));
    setConfirming({ userId, name: people.find((p) => p.id === userId)?.name ?? "them", amount });
  };

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">Record a refund</h3>
        <p className="text-sm text-muted">Send the money back by bank transfer first, then record it here so everyone&apos;s balance is right.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="refund-person" className="text-sm font-semibold">
          Paid back to
        </label>
        {/* Keyed on the value so it keeps the choice after the form resets (see the plan's day picker). */}
        <select
          key={v.userId}
          id="refund-person"
          name="userId"
          defaultValue={v.userId}
          disabled={confirming !== null}
          className="h-12 rounded-xl border border-border bg-surface px-3 text-base text-text outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-3 focus:ring-primary-soft"
        >
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({formatNaira(p.balance)} in)
            </option>
          ))}
        </select>
        {/* While confirming, the choice is locked: a disabled select isn't submitted, so it rides along here. */}
        {confirming && <input type="hidden" name="userId" value={confirming.userId} />}
        {state.issues?.userId && <p className="text-sm font-medium text-danger">{state.issues.userId.join(". ")}</p>}
      </div>
      <Field
        id="refund-amount"
        label="How much (₦)"
        name="amount"
        inputMode="decimal"
        required
        autoComplete="off"
        defaultValue={v.amount}
        errors={state.issues?.amount}
        readOnly={confirming !== null}
      />
      <Field
        id="refund-note"
        label="Note (optional)"
        name="note"
        placeholder="Trip cancelled"
        maxLength={200}
        autoComplete="off"
        defaultValue={v.note}
        errors={state.issues?.note}
        readOnly={confirming !== null}
      />

      {confirming ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-neutral-soft p-4 text-on-neutral-soft">
          <p className="text-sm">
            Record that you&apos;ve paid {confirming.amount} back to {confirming.name}? Everyone in the group will see it, and it
            can&apos;t be edited later.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={buttonStyles({ size: "sm" })}>
              {pending ? "Recording…" : "Yes, record it"}
            </button>
            <button type="button" onClick={() => setConfirming(null)} disabled={pending} className={buttonStyles({ variant: "quiet", size: "sm" })}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={ask} className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}>
          <Undo2 size={16} aria-hidden="true" />
          Record refund
        </button>
      )}

      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
      <p role="status" className="sr-only">
        {state.recorded ? "Refund recorded" : ""}
      </p>
    </form>
  );
}
