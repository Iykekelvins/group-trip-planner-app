"use client";

import { Receipt } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { formatNaira } from "@/lib/format";
import { nairaInputToKobo } from "@/lib/naira-input";
import { recordSpend } from "./actions";
import type { SpendState } from "./states";

// The group owner records what the pot paid for. Spends are permanent, so "Record" first checks the
// fields and asks, in place, with the amount and what it's for; only "Yes" sends it.
export function SpendForm({
  groupId,
  tripId,
  held,
  milestones,
}: {
  groupId: string;
  tripId: string;
  held: string; // what the trip holds now, formatted
  milestones: { id: string; label: string }[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [confirming, setConfirming] = useState<{ description: string; amount: string } | null>(null);
  const [state, action, pending] = useActionState(async (prev: SpendState, form: FormData) => {
    const result = await recordSpend(groupId, tripId, prev, form);
    setConfirming(null);
    return result;
  }, {});
  const v = state.values ?? { description: "", amount: "", milestoneId: "" };

  const ask = () => {
    const form = formRef.current;
    if (!form?.reportValidity()) return; // the browser points at what's missing
    const data = new FormData(form);
    // Shown formatted ("₦120,000") when it's an amount; as typed otherwise (the server then says why).
    const typed = nairaInputToKobo(String(data.get("amount")));
    const amount = "kobo" in typed && typed.kobo !== null ? formatNaira(typed.kobo) : String(data.get("amount"));
    setConfirming({ description: String(data.get("description")), amount });
  };

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">Record a spend</h3>
        <p className="text-sm text-muted">What the pot paid for. The trip holds {held}.</p>
      </div>
      <Field
        id="spend-description"
        label="What for?"
        name="description"
        placeholder="Beach house deposit"
        maxLength={200}
        required
        autoComplete="off"
        defaultValue={v.description}
        errors={state.issues?.description}
        readOnly={confirming !== null}
      />
      <Field
        id="spend-amount"
        label="How much (₦)"
        name="amount"
        inputMode="decimal"
        placeholder="120,000"
        required
        autoComplete="off"
        defaultValue={v.amount}
        errors={state.issues?.amount}
        readOnly={confirming !== null}
      />
      {milestones.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="spend-milestone" className="text-sm font-semibold">
            Paid from which deadline&apos;s money? (optional)
          </label>
          <select
            id="spend-milestone"
            name="milestoneId"
            defaultValue={v.milestoneId}
            className="h-12 rounded-xl border border-border bg-surface px-3 text-base text-text outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-3 focus:ring-primary-soft"
          >
            <option value="">Not tied to a deadline</option>
            {milestones.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {confirming ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-neutral-soft p-4 text-on-neutral-soft">
          <p className="text-sm">
            Record {confirming.amount} for &ldquo;{confirming.description}&rdquo;? Everyone in the group will see
            it, and it can&apos;t be edited later.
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
          <Receipt size={16} aria-hidden="true" />
          Record spend
        </button>
      )}

      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
      <p role="status" className="sr-only">
        {state.recorded ? "Spend recorded" : ""}
      </p>
    </form>
  );
}
