"use client";

import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { setPayBy } from "./actions";
import type { PayByState } from "./states";

// The organiser picks the pay-by date (it starts from the saved one, or a suggestion). Only days
// from today up to the trip's first day can be picked.
export function PayByForm({
  groupId,
  tripId,
  start,
  min,
  max,
}: {
  groupId: string;
  tripId: string;
  start: string;
  min: string;
  max?: string;
}) {
  const [state, action, pending] = useActionState(setPayBy.bind(null, groupId, tripId), {} as PayByState);

  return (
    <form action={action} className="flex max-w-md flex-col gap-4 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6">
      <Field
        id="pay-by"
        label="Everything paid by"
        name="payBy"
        type="date"
        min={min}
        max={max}
        required
        defaultValue={state.value ?? start}
        errors={state.issues?.payBy}
      />
      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}>
        {pending ? "Saving…" : "Save the date"}
      </button>
    </form>
  );
}
