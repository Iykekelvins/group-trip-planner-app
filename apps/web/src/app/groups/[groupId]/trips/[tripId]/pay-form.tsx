"use client";

import { CreditCard } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { startPayment } from "./actions";
import type { PayState } from "./states";

// "Pay ₦X now" for everything still owed (or the next deadline, on older trips), or another amount (folded away). Either way the browser
// goes to the provider's checkout, and comes back to the payment's own page.
export function PayForm({
  groupId,
  tripId,
  attemptKey,
  next,
  min,
  max,
}: {
  groupId: string;
  tripId: string;
  attemptKey: string;
  next: string; // what to pay now, formatted
  min: string;
  max: string;
}) {
  const [state, action, pending] = useActionState(startPayment.bind(null, groupId, tripId, attemptKey), {} as PayState);

  return (
    <div className="flex flex-col gap-3">
      <form action={action}>
        <button type="submit" disabled={pending} className={buttonStyles({ variant: "accent" })}>
          <CreditCard size={18} aria-hidden="true" />
          {pending ? "Opening checkout…" : `Pay ${next} now`}
        </button>
      </form>
      {/* The payer pays Bachs' fee (its "customer pays fee" setting), so the whole amount reaches
          the trip. Bachs' rates for Nigerian payments: keep in step with docs.bachs.io/for-you/fees. */}
      <p className="text-sm text-muted">Bachs adds its fee on top at checkout: 1.5% by bank transfer (at most ₦2,000), 2% by card.</p>

      <details className="group" open={Boolean(state.issues?.amount || state.values?.amount)}>
        <summary className="cursor-pointer text-sm text-muted underline underline-offset-4 hover:text-text">Pay a different amount</summary>
        <form action={action} className="mt-3 flex flex-col gap-3">
          <Field
            id="pay-amount"
            label="Amount (₦)"
            hint={`Between ${min} and ${max}.`}
            name="amount"
            inputMode="decimal"
            required
            autoComplete="off"
            defaultValue={state.values?.amount}
            errors={state.issues?.amount}
          />
          <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}>
            {pending ? "Opening checkout…" : "Pay this amount"}
          </button>
        </form>
      </details>

      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
    </div>
  );
}
