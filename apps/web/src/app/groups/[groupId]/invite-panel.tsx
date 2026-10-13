"use client";

import { Check, Copy, Link2, Link2Off, Share2 } from "lucide-react";
import { useActionState, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { formatDate } from "@/lib/format";
import { inviteAction } from "./actions";
import type { InviteState } from "./states";

// Organisers only. Makes a link that anyone can open to join the group, copies or shares it, and
// switches it off. The link is built here from the browser's own address, so it's right on any
// host (localhost, a preview deployment, production) without the server knowing its public URL.
export function InvitePanel({ groupId, groupName }: { groupId: string; groupName: string }) {
  const [state, action, pending] = useActionState(inviteAction.bind(null, groupId), {} as InviteState);
  const [copied, setCopied] = useState(false);
  // Only ever set in the browser (after "Create link"), so reading window/navigator here is safe.
  const link = state.token ? `${window.location.origin}/invite/${state.token}` : null;
  // navigator.share exists on phones (WhatsApp, Messages…), not on most desktops.
  const canShare = link !== null && typeof navigator.share === "function";

  async function copy() {
    if (!link) return;
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function share() {
    if (!link) return;
    try {
      await navigator.share({ title: `Join ${groupName} on Group Trips`, url: link });
    } catch {
      // Closing the share sheet throws; nothing to do.
    }
  }

  return (
    <section aria-labelledby="invite-heading" className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-border p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 id="invite-heading" className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">
          Invite people
        </h2>
        <p className="text-muted">
          Anyone with the link can join this group. Send it only to people you&apos;re travelling with.
        </p>
      </div>

      {link && state.expiresAt && (
        <div className="flex flex-col gap-3">
          <p className="rounded-xl bg-surface px-4 py-3 font-mono text-sm break-all" aria-label="Invite link">
            {link}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={copy} className={buttonStyles()}>
              {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
              {copied ? "Copied" : "Copy link"}
            </button>
            {canShare && (
              <button type="button" onClick={share} className={buttonStyles({ variant: "outline" })}>
                <Share2 size={18} aria-hidden="true" /> Share
              </button>
            )}
          </div>
          <p className="text-sm text-muted">
            Works until {formatDate(state.expiresAt)}. We only show it once: copy it now, or make a new one later.
          </p>
          <p role="status" className="sr-only">
            {copied ? "Link copied" : ""}
          </p>
        </div>
      )}

      {state.turnedOff && (
        <p role="status" className="rounded-xl bg-neutral-soft px-4 py-3 text-sm font-medium text-on-neutral-soft">
          The invite link is off. Nobody can join with it any more.
        </p>
      )}

      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}

      <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="submit"
          name="intent"
          value="create"
          disabled={pending}
          className={buttonStyles({ variant: link ? "outline" : "primary", className: "w-full sm:w-auto" })}
        >
          <Link2 size={18} aria-hidden="true" />
          {pending ? "One moment…" : link ? "Make a new link" : "Create invite link"}
        </button>
        {/* Works on whatever link is live, even one made on an earlier visit. */}
        <button
          type="submit"
          name="intent"
          value="off"
          disabled={pending}
          className={buttonStyles({ variant: "quiet", size: "sm", className: "self-start sm:self-auto" })}
        >
          <Link2Off size={16} aria-hidden="true" /> Turn off link
        </button>
      </form>
      {link && <p className="-mt-2 text-sm text-muted">A new link turns this one off.</p>}
    </section>
  );
}
