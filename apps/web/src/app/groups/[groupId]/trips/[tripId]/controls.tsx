"use client";

import { Check, Plus, Vote } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { addOption, moveTrip, vote } from "./actions";
import type { ActionResult, AddOptionState } from "./states";

function Problem({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
      {message}
    </p>
  );
}

// One option's vote: "Vote", or once voted, "Voted" (pressing it again takes the vote back).
export function VoteButton({
  groupId,
  tripId,
  optionId,
  votedByMe,
  label,
}: {
  groupId: string;
  tripId: string;
  optionId: string;
  votedByMe: boolean;
  label: string;
}) {
  // The server action itself, with its values attached (not a wrapper function), so the form
  // works even if it's pressed before the page's JavaScript has loaded.
  const [state, action, pending] = useActionState(vote.bind(null, groupId, tripId, optionId, !votedByMe), {} as ActionResult);
  return (
    <form action={action} className="flex flex-col items-end gap-2">
      <button
        type="submit"
        disabled={pending}
        aria-pressed={votedByMe}
        aria-label={votedByMe ? `Take back your vote for ${label}` : `Vote for ${label}`}
        className={buttonStyles({ variant: votedByMe ? "primary" : "outline", size: "sm" })}
      >
        {votedByMe ? <Check size={16} aria-hidden="true" /> : <Vote size={16} aria-hidden="true" />}
        {votedByMe ? "Voted" : "Vote"}
      </button>
      <Problem message={state.message} />
    </form>
  );
}

// Suggest another destination or date range for the ballot.
export function AddOptionForm({ groupId, tripId, kind }: { groupId: string; tripId: string; kind: "destination" | "dates" }) {
  const [state, action, pending] = useActionState(addOption.bind(null, groupId, tripId, kind), {} as AddOptionState);
  const v = state.values ?? {};

  return (
    <form action={action} className="flex flex-col gap-3 border-t-2 border-dashed border-border pt-4">
      {kind === "destination" ? (
        <Field
          label="Suggest a destination"
          name="label"
          placeholder="Cape Coast"
          maxLength={120}
          required
          autoComplete="off"
          defaultValue={v.label}
          errors={state.issues?.label}
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="From" name="startsOn" type="date" required defaultValue={v.startsOn} errors={state.issues?.startsOn} />
          <Field label="To" name="endsOn" type="date" required defaultValue={v.endsOn} errors={state.issues?.endsOn} />
        </div>
      )}
      <Problem message={state.message} />
      <p role="status" className="sr-only">
        {state.added ? "Added to the ballot" : ""}
      </p>
      <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}>
        <Plus size={16} aria-hidden="true" />
        {pending ? "Adding…" : kind === "destination" ? "Add destination" : "Add dates"}
      </button>
    </form>
  );
}

// The organiser opens the ballots once there's something to choose between.
export function OpenVoting({ groupId, tripId }: { groupId: string; tripId: string }) {
  const [state, action, pending] = useActionState(moveTrip.bind(null, groupId, tripId, "voting"), {} as ActionResult);
  return (
    <form action={action} className="flex flex-col gap-3">
      <button type="submit" disabled={pending} className={buttonStyles({ className: "self-start" })}>
        <Vote size={18} aria-hidden="true" />
        {pending ? "Opening…" : "Open voting"}
      </button>
      <Problem message={state.message} />
    </form>
  );
}
