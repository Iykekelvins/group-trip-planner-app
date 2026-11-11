"use client";

import { Check, Hand } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { askToOrganise } from "./actions";
import type { OrganiserInterestState } from "./organiser-interest-state";

const initial: OrganiserInterestState = {};

// For people who can't start groups (they're invite-only: every payment goes to one account for now).
// Says why, honestly, and lets them put their hand up to organise later. Sits where "New group" would.
export function OrganiserInterest({ alreadyAsked }: { alreadyAsked: boolean }) {
  const [state, action, pending] = useActionState(askToOrganise, initial);
  const onTheList = alreadyAsked || state.saved;

  return (
    <section
      aria-labelledby="organise-heading"
      className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6"
    >
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Organisers</p>
        <h2 id="organise-heading" className="text-xl font-semibold">
          Want to organise your own trips?
        </h2>
        <p className="text-muted">
          Not yet. While Group Trips is in early testing, all payments go to one account, so only invited groups can
          collect money. Put your hand up and you&apos;ll be among the first to know when organisers can join.
        </p>
      </div>

      {onTheList ? (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-success-soft px-4 py-3 font-medium text-on-success-soft">
          <Check size={18} aria-hidden="true" />
          Thanks, you&apos;re on the list.
        </p>
      ) : (
        <form action={action} className="flex flex-col gap-4">
          <Field
            id="trip-kind"
            label="What kind of trips do you run? (optional)"
            name="tripKind"
            placeholder="Friends, family, paid group trips…"
            maxLength={200}
            autoComplete="off"
            defaultValue={state.tripKind}
            errors={state.issues?.tripKind}
          />
          {state.message && (
            <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-on-danger-soft">
              {state.message}
            </p>
          )}
          <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", className: "sm:self-start" })}>
            <Hand size={18} aria-hidden="true" />
            {pending ? "Saving…" : "I'd like to organise trips"}
          </button>
        </form>
      )}
    </section>
  );
}
