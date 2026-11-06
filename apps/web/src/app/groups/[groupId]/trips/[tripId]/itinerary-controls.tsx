"use client";

import { Plus, X } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { addItineraryItem, removeItineraryItem } from "./actions";
import type { ActionResult, ItineraryState } from "./states";

// Adds a line to the plan. The day is picked from the trip's own days, so it can't fall outside
// them; leaving the time blank makes it an all-day item. The day stays picked for the next one.
export function AddItineraryForm({ groupId, tripId, days }: { groupId: string; tripId: string; days: { value: string; label: string }[] }) {
  const [state, action, pending] = useActionState(addItineraryItem.bind(null, groupId, tripId), {} as ItineraryState);
  const v = state.values ?? { day: days[0]?.value ?? "", time: "", title: "", location: "", notes: "" };

  return (
    <form action={action} className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6">
      <h3 className="font-semibold">Add to the plan</h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="plan-day" className="text-sm font-semibold">
            Day
          </label>
          {/* Same look as Field's input; text-base stops iOS Safari zooming in. Keyed on the value: after
              an action React resets the form, and a select resets to the option it first rendered
              with, not to a newer defaultValue. A new key renders it afresh with the right one. */}
          <select
            key={v.day}
            id="plan-day"
            name="day"
            defaultValue={v.day}
            className="h-12 rounded-xl border border-border bg-surface px-3 text-base text-text outline-none transition-[border-color,box-shadow] focus:border-primary focus:ring-3 focus:ring-primary-soft"
          >
            {days.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
          {state.issues?.day && <p className="text-sm font-medium text-danger">{state.issues.day.join(". ")}</p>}
        </div>
        {/* No hint here: it would push this box below the day picker beside it. Blank means all day. */}
        <Field id="plan-time" label="Time (optional)" name="time" type="time" defaultValue={v.time} errors={state.issues?.time} />
      </div>
      <Field
        id="plan-title"
        label="What's happening?"
        name="title"
        placeholder="Boat to the island"
        maxLength={120}
        required
        autoComplete="off"
        defaultValue={v.title}
        errors={state.issues?.title}
      />
      <Field
        id="plan-location"
        label="Where (optional)"
        name="location"
        placeholder="Jetty 2, Marina"
        maxLength={200}
        autoComplete="off"
        defaultValue={v.location}
        errors={state.issues?.location}
      />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="plan-notes" className="text-sm font-semibold">
          Notes (optional)
        </label>
        <textarea
          id="plan-notes"
          name="notes"
          rows={3}
          maxLength={2000}
          defaultValue={v.notes}
          placeholder="Bring cash for the boatman"
          className="rounded-xl border border-border bg-surface px-3.5 py-3 text-base text-text outline-none transition-[border-color,box-shadow] placeholder:text-muted focus:border-primary focus:ring-3 focus:ring-primary-soft"
        />
      </div>
      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
      <p role="status" className="sr-only">
        {state.added ? "Added to the plan" : ""}
      </p>
      <button type="submit" disabled={pending} className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}>
        <Plus size={16} aria-hidden="true" />
        {pending ? "Adding…" : "Add to the plan"}
      </button>
    </form>
  );
}

// Takes a line off the plan. No "are you sure?": it's quick to add back.
export function RemoveItineraryItem({ groupId, tripId, itemId, title }: { groupId: string; tripId: string; itemId: string; title: string }) {
  const [state, action, pending] = useActionState(removeItineraryItem.bind(null, groupId, tripId, itemId), {} as ActionResult);
  return (
    <form action={action} className="contents">
      <button
        type="submit"
        disabled={pending}
        aria-label={`Remove ${title} from the plan`}
        className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-danger-soft hover:text-on-danger-soft focus-visible:outline-3 focus-visible:outline-primary disabled:opacity-50"
      >
        <X size={16} aria-hidden="true" />
      </button>
      {state.message && (
        <span role="alert" className="basis-full text-xs font-medium text-danger">
          {state.message}
        </span>
      )}
    </form>
  );
}
