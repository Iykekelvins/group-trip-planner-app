"use client";

import { UsersRound } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { updateGoing } from "./actions";
import { PeoplePicker } from "./people-picker";
import type { GoingState } from "./states";

// The organiser changes who's going on a confirmed trip, before funding starts.
// Folded away under the list; the page remounts it after a save, so it closes on the new list.
export function GoingForm({
  groupId,
  tripId,
  members,
  going,
  myId,
}: {
  groupId: string;
  tripId: string;
  members: { id: string; name: string }[];
  going: string[];
  myId: string;
}) {
  const [state, action, pending] = useActionState(updateGoing.bind(null, groupId, tripId), {} as GoingState);

  return (
    <details className="group rounded-3xl border-2 border-dashed border-border">
      <summary className="flex min-h-14 list-none items-center gap-2 rounded-3xl px-5 py-4 font-semibold transition-colors hover:text-on-accent-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-6">
        <UsersRound size={18} aria-hidden="true" />
        Change who&apos;s going
      </summary>
      <form action={action} className="flex flex-col gap-5 px-5 pb-5 sm:px-6 sm:pb-6">
        <p className="max-w-2xl text-sm text-muted">
          Someone dropped out, or wants in? You can change this until funding starts.
        </p>
        <PeoplePicker
          id="going"
          members={members}
          picked={state.values ?? going}
          myId={myId}
          errors={state.issues?.participantIds}
        />
        {state.message && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
            {state.message}
          </p>
        )}
        <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", className: "self-start" })}>
          {pending ? "Saving…" : "Save who's going"}
        </button>
      </form>
    </details>
  );
}
