"use client";

import { Plus } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { createTrip } from "./actions";
import type { CreateTripState } from "./states";

// "Suggest a trip": folded away under one line (a native <details>, so it opens without
// JavaScript) until someone wants it; open from the start when the group has no trips yet.
export function NewTripForm({ groupId, open }: { groupId: string; open: boolean }) {
  const [state, action, pending] = useActionState(createTrip.bind(null, groupId), {} as CreateTripState);
  const v = state.values ?? {};

  return (
    <details open={open} className="group rounded-3xl border-2 border-dashed border-border">
      <summary className="flex min-h-14 list-none items-center gap-2 rounded-3xl px-5 py-4 font-semibold transition-colors hover:text-on-accent-soft focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-6">
        <Plus size={18} className="transition-transform duration-200 group-open:rotate-45 motion-reduce:transition-none" aria-hidden="true" />
        Suggest a trip
      </summary>
      <form action={action} className="flex flex-col gap-4 px-5 pb-5 sm:px-6 sm:pb-6">
        <p className="text-sm text-muted">
          Only the name is needed. Where, when and roughly how much can be filled in now or decided together later.
          You&apos;ll organise it.
        </p>
        <Field
          label="Trip name"
          name="title"
          placeholder="Zanzibar at Easter"
          maxLength={80}
          required
          autoComplete="off"
          defaultValue={v.title}
          errors={state.issues?.title}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Where?"
            name="destination"
            placeholder="Zanzibar"
            maxLength={120}
            autoComplete="off"
            defaultValue={v.destination}
            errors={state.issues?.destination}
          />
          <Field
            label="When, roughly?"
            name="roughDates"
            placeholder="Sometime in December"
            maxLength={100}
            autoComplete="off"
            defaultValue={v.roughDates}
            errors={state.issues?.roughDates}
          />
        </div>
        <Field
          label="Rough cost per person (₦)"
          name="cost"
          inputMode="decimal"
          placeholder="250,000"
          autoComplete="off"
          defaultValue={v.cost}
          errors={state.issues?.estimatedCostPerPerson}
        />
        {state.message && (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-on-danger-soft">
            {state.message}
          </p>
        )}
        <p role="status" className="sr-only">
          {state.created ? `Suggested ${state.created}` : ""}
        </p>
        <button type="submit" disabled={pending} className={buttonStyles({ className: "sm:self-start" })}>
          {pending ? "Adding…" : "Add the trip"}
        </button>
      </form>
    </details>
  );
}
