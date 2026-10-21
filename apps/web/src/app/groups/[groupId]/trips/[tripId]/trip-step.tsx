"use client";

import type { TripStatus } from "@trip/shared";
import { useActionState, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { moveTrip } from "./actions";
import type { ActionResult } from "./states";

// One of the organiser's one-way moves (started, finished, cancelled). Each asks first, in place,
// saying what changes; the API decides whether it's allowed and explains if not.
export function TripStep({
  groupId,
  tripId,
  to,
  label,
  question,
  yes,
  danger = false,
  quiet = false,
}: {
  groupId: string;
  tripId: string;
  to: TripStatus;
  label: string;
  question: string;
  yes: string;
  danger?: boolean;
  quiet?: boolean; // a text link rather than a button (for cancelling)
}) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(async () => {
    const result = await moveTrip(groupId, tripId, to);
    setConfirming(false);
    return result;
  }, {} as ActionResult);

  return (
    <div className="flex flex-col gap-3">
      {confirming ? (
        <form action={action} className="flex flex-col gap-3 rounded-2xl bg-neutral-soft p-4 text-on-neutral-soft">
          <p className="text-sm">{question}</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={buttonStyles({ variant: danger ? "danger" : "primary", size: "sm" })}>
              {pending ? "One moment…" : yes}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={buttonStyles({ variant: "quiet", size: "sm" })}>
              Never mind
            </button>
          </div>
        </form>
      ) : quiet ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="self-start text-sm font-semibold text-muted underline underline-offset-4 transition-colors hover:text-danger"
        >
          {label}
        </button>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={buttonStyles({ className: "self-start" })}>
          {label}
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
