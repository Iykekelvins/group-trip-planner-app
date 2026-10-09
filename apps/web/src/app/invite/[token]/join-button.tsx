"use client";

import { ArrowRight } from "lucide-react";
import { useActionState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { joinGroup, type JoinState } from "./actions";

export function JoinButton({ token }: { token: string }) {
  const [state, action, pending] = useActionState(joinGroup.bind(null, token), {} as JoinState);
  return (
    <form action={action} className="flex flex-col gap-3">
      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={pending} className={buttonStyles({ variant: "accent", className: "w-full" })}>
        {pending ? "Joining…" : "Join the group"} <ArrowRight size={18} aria-hidden="true" />
      </button>
    </form>
  );
}
