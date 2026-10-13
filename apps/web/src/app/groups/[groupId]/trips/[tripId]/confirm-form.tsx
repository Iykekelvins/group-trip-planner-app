"use client";

import { Check, TicketCheck } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { confirmTrip } from "./actions";
import type { ConfirmState } from "./states";

type Prefill = { destination: string; startsOn: string; endsOn: string };

// The organiser's final call: where, when and who's going. Pre-filled with the ballot leaders
// (the page passes them in), but any of it can be changed: the votes guide, they don't decide.
// Folded away in a native <details> until the organiser is ready.
export function ConfirmForm({
  groupId,
  tripId,
  prefill,
  members,
  myId,
}: {
  groupId: string;
  tripId: string;
  prefill: Prefill;
  members: { id: string; name: string }[];
  myId: string;
}) {
  const [state, action, pending] = useActionState(confirmTrip.bind(null, groupId, tripId), {} as ConfirmState);
  const v = state.values ?? { ...prefill, participantIds: members.map((m) => m.id) };
  const going = new Set(v.participantIds);

  return (
    <details className="group rounded-3xl border-2 border-primary bg-surface">
      <summary className="flex min-h-14 list-none items-center gap-2 rounded-3xl px-5 py-4 font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-6">
        <TicketCheck size={18} aria-hidden="true" />
        Confirm the trip
        <span className="ml-auto font-mono text-xs font-normal tracking-widest text-muted uppercase group-open:hidden">
          Organiser
        </span>
      </summary>
      <form action={action} className="flex flex-col gap-5 px-5 pb-5 sm:px-6 sm:pb-6">
        <p className="max-w-2xl text-sm text-muted">
          This closes the ballots and locks in where, when and who&apos;s going. Filled in with what&apos;s leading;
          change anything you need to.
        </p>
        <Field
          id="confirm-destination"
          label="Destination"
          name="destination"
          maxLength={120}
          required
          autoComplete="off"
          defaultValue={v.destination}
          errors={state.issues?.destination}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="confirm-startsOn"
            label="First day"
            name="startsOn"
            type="date"
            required
            defaultValue={v.startsOn}
            errors={state.issues?.startsOn}
          />
          <Field
            id="confirm-endsOn"
            label="Last day"
            name="endsOn"
            type="date"
            required
            defaultValue={v.endsOn}
            errors={state.issues?.endsOn}
          />
        </div>

        <fieldset aria-describedby={state.issues?.participantIds ? "confirm-going-error" : undefined} className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">Who&apos;s going</legend>
          <ul className="flex flex-wrap gap-2">
            {members.map((m) => (
              <li key={m.id}>
                {/* A pill-shaped checkbox: the real input stays (keyboard, forms without JS), drawn as a chip. */}
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-border px-4 py-1.5 font-semibold transition-colors has-checked:border-primary has-checked:bg-primary-soft has-checked:text-on-primary-soft has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary">
                  <input
                    type="checkbox"
                    name="participantIds"
                    value={m.id}
                    defaultChecked={going.has(m.id)}
                    className="peer sr-only"
                  />
                  <Check size={16} className="hidden peer-checked:block" aria-hidden="true" />
                  {m.id === myId ? `${m.name} (you)` : m.name}
                </label>
              </li>
            ))}
          </ul>
          {state.issues?.participantIds && (
            <p id="confirm-going-error" className="text-sm font-medium text-danger">
              {state.issues.participantIds.join(". ")}
            </p>
          )}
        </fieldset>

        {state.message && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
            {state.message}
          </p>
        )}
        <button type="submit" disabled={pending} className={buttonStyles({ className: "self-start" })}>
          <TicketCheck size={18} aria-hidden="true" />
          {pending ? "Confirming…" : "Confirm the trip"}
        </button>
      </form>
    </details>
  );
}
