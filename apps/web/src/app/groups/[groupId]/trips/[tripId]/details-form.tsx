"use client";

import { Pencil } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { type TripFieldValues, TripFields } from "../../trip-fields";
import { updateDetails } from "./actions";
import type { DetailsState } from "./states";

// The organiser changes the name, where or when (often: adding the dates once they're fixed),
// until funding starts. Folded away under the trip's ticket; open when the dates are still missing,
// since they're needed before funding can start.
export function DetailsForm({
  groupId,
  tripId,
  current,
  open,
}: {
  groupId: string;
  tripId: string;
  current: TripFieldValues;
  open: boolean;
}) {
  const [state, action, pending] = useActionState(updateDetails.bind(null, groupId, tripId), {} as DetailsState);

  return (
    <details open={open} className="group rounded-3xl border-2 border-dashed border-border">
      <summary
        id="details-heading"
        className="flex min-h-14 list-none items-center gap-2 rounded-3xl px-5 py-4 font-semibold transition-colors hover:text-on-accent-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-6"
      >
        <Pencil size={18} aria-hidden="true" />
        {current.startsOn ? "Change the trip's details" : "Add the dates"}
      </summary>
      <form action={action} className="flex flex-col gap-5 px-5 pb-5 sm:px-6 sm:pb-6">
        <TripFields id="details" values={state.values ?? current} issues={state.issues} />
        {state.message && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
            {state.message}
          </p>
        )}
        <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", className: "self-start" })}>
          {pending ? "Saving…" : "Save"}
        </button>
      </form>
    </details>
  );
}
