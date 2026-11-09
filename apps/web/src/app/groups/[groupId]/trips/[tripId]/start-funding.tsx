"use client";

import { Banknote } from "lucide-react";
import { useActionState, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { startFunding } from "./actions";
import type { ActionResult } from "./states";

// The organiser's last planning step. It can't be taken back (after this the trip can only be
// cancelled), so it asks first, in place, and says exactly what gets locked.
// Stays mounted when the plan isn't ready (showing no button), so if the API refuses because
// something changed meanwhile, its explanation survives the refresh that shows what changed.
export function StartFundingButton({ groupId, tripId, total, ready }: { groupId: string; tripId: string; total: string; ready: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(async () => {
    const result = await startFunding(groupId, tripId);
    setConfirming(false);
    return result;
  }, {} as ActionResult);

  return (
    <div className="flex flex-col gap-3">
      {!ready ? null : confirming ? (
        <form action={action} className="flex flex-col gap-3 rounded-2xl bg-neutral-soft p-4 text-on-neutral-soft">
          <p className="text-sm">
            Start collecting {total}? Who&apos;s going, everyone&apos;s share, the budget and the pay-by date are fixed from now
            on. There&apos;s
            no going back to planning: after this the trip can only be cancelled.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={buttonStyles({ size: "sm" })}>
              {pending ? "Starting…" : "Yes, start funding"}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={buttonStyles({ variant: "quiet", size: "sm" })}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={buttonStyles({ className: "self-start" })}>
          <Banknote size={18} aria-hidden="true" />
          Start funding
        </button>
      )}
      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
    </div>
  );
}
