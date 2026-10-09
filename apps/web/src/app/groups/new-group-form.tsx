"use client";

import { Plus } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { createGroup } from "./actions";
import type { CreateGroupState } from "./create-group-state";

const initial: CreateGroupState = {};

// "Start a group": a blank ticket with a dashed edge, waiting to be filled in.
export function NewGroupForm({ first }: { first: boolean }) {
  const [state, action, pending] = useActionState(createGroup, initial);

  return (
    <form action={action} className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <p className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">{first ? "Your first group" : "New group"}</p>
        <p className="text-muted">You&apos;ll be its organiser: you invite people and run its trips.</p>
      </div>
      <Field
        label="Group name"
        name="name"
        placeholder="Uni friends, The cousins…"
        maxLength={60}
        required
        autoComplete="off"
        defaultValue={state.name}
        errors={state.issues?.name}
      />
      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
      {/* Announced to screen readers; the new ticket itself appears in the list. */}
      <p role="status" className="sr-only">
        {state.created ? `Created ${state.created}` : ""}
      </p>
      <button type="submit" disabled={pending} className={buttonStyles({ className: "sm:self-start" })}>
        <Plus size={18} aria-hidden="true" />
        {pending ? "Creating…" : "Create group"}
      </button>
    </form>
  );
}
