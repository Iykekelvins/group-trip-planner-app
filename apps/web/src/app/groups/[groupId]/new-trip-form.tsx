"use client";

import { Plus } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { PeoplePicker } from "@/components/people-picker";
import { createTrip } from "./actions";
import type { CreateTripState } from "./states";
import { TripFields } from "./trip-fields";

// "New trip": the one the group already agreed on in their chat. Folded away under one line (a
// native <details>, so it opens without JavaScript); open from the start when there are no trips yet.
// Everyone's ticked as going to begin with: untick whoever isn't.
export function NewTripForm({
  groupId,
  open,
  members,
  myId,
}: {
  groupId: string;
  open: boolean;
  members: { id: string; name: string }[];
  myId: string;
}) {
  const [state, action, pending] = useActionState(createTrip.bind(null, groupId), {} as CreateTripState);

  return (
    <details open={open} className="group rounded-3xl border-2 border-dashed border-border">
      <summary className="flex min-h-14 list-none items-center gap-2 rounded-3xl px-5 py-4 font-semibold transition-colors hover:text-on-accent-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-6">
        <Plus size={18} className="transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none" aria-hidden="true" />
        New trip
      </summary>
      <form action={action} className="flex flex-col gap-5 px-5 pb-5 sm:px-6 sm:pb-6">
        <p className="text-sm text-muted">Agreed on a trip in your group chat? Put it here. You&apos;ll organise it: the plan and the money, with everyone able to see both.</p>
        <TripFields id="new-trip" values={state.values ?? {}} issues={state.issues} />
        <PeoplePicker
          id="new-trip-going"
          members={members}
          picked={state.picked ?? members.map((m) => m.id)}
          myId={myId}
          errors={state.issues?.participantIds}
        />
        {state.message && (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-on-danger-soft">
            {state.message}
          </p>
        )}
        <p role="status" className="sr-only">
          {state.created ? `Added ${state.created}` : ""}
        </p>
        <button type="submit" disabled={pending} className={buttonStyles({ className: "sm:self-start" })}>
          {pending ? "Adding…" : "Add the trip"}
        </button>
      </form>
    </details>
  );
}
