"use client";

import { useActionState, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { leaveGroup, memberAction } from "./actions";
import type { MemberActionState } from "./states";

type Pending = "admin" | "remove" | null;

const link = "font-semibold underline underline-offset-4 transition-colors hover:text-text disabled:opacity-60";

// What an organiser can do to another member, under their name in the manifest. Both changes
// stick (organisers can't be demoted or removed, and a removed person needs a new invite to come
// back), so each asks first, in place rather than in a pop-up.
export function MemberActions({ groupId, userId, name }: { groupId: string; userId: string; name: string }) {
  const [confirming, setConfirming] = useState<Pending>(null);
  // Closes the confirmation once the API has answered: on success the page refreshes; on a
  // refusal, only its explanation stays.
  const [state, action, pending] = useActionState(async (prev: MemberActionState, form: FormData) => {
    const result = await memberAction(groupId, userId, prev, form);
    setConfirming(null);
    return result;
  }, {});

  return (
    <div className="flex flex-col gap-2">
      {confirming ? (
        <form action={action} className="flex flex-col gap-3 rounded-2xl bg-neutral-soft p-3 text-on-neutral-soft">
          <p className="text-sm">
            {confirming === "remove"
              ? `Remove ${name} from the group? They'd need a new invite link to come back.`
              : `Make ${name} an organiser? They'll be able to invite and remove people. Organisers can't be removed or demoted.`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              name="intent"
              value={confirming}
              disabled={pending}
              className={buttonStyles({ variant: confirming === "remove" ? "danger" : "primary", size: "sm" })}
            >
              {pending ? "One moment…" : confirming === "remove" ? `Yes, remove ${name}` : "Yes, make organiser"}
            </button>
            <button type="button" onClick={() => setConfirming(null)} disabled={pending} className={buttonStyles({ variant: "quiet", size: "sm" })}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          <button type="button" onClick={() => setConfirming("admin")} className={link}>
            Make organiser
          </button>
          <button type="button" onClick={() => setConfirming("remove")} className={`${link} hover:text-danger`}>
            Remove
          </button>
        </div>
      )}
      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
    </div>
  );
}

// Leaving the group yourself. The only member leaving deletes the group, so that's spelled out.
export function LeaveGroup({ groupId, onlyMember }: { groupId: string; onlyMember: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(async () => {
    const result = await leaveGroup(groupId); // on success this redirects to your groups
    setConfirming(false);
    return result;
  }, {} as MemberActionState);

  return (
    <div className="flex flex-col gap-3">
      {confirming ? (
        <form action={action} className="flex flex-col gap-3 rounded-2xl bg-neutral-soft p-4 text-on-neutral-soft">
          <p className="text-sm">
            {onlyMember
              ? "You're the only member, so leaving deletes the group and its trips."
              : "Leave this group? You'd need a new invite link to come back."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={buttonStyles({ variant: "danger", size: "sm" })}>
              {pending ? "Leaving…" : onlyMember ? "Yes, delete the group" : "Yes, leave"}
            </button>
            <button type="button" onClick={() => setConfirming(false)} disabled={pending} className={buttonStyles({ variant: "quiet", size: "sm" })}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={`${link} self-start text-sm text-muted hover:text-danger`}>
          Leave group
        </button>
      )}
      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}
    </div>
  );
}
