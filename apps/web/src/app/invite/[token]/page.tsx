import type { InvitePreview } from "@trip/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { JoinButton } from "./join-button";

// Opened from WhatsApp, often before the person has an account: it works logged out.
// Shows only what the API's preview gives (the group's name and size, never who's in it).
export const metadata: Metadata = {
  title: "You're invited",
  // The link is the permission to join: keep it out of search engines, and don't send it on to
  // other sites in the Referer header.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-4 py-10">
      <Link href="/" aria-label="Group Trips home" className="self-start">
        <Logo />
      </Link>
      <Suspense fallback={<div className="h-80 animate-pulse rounded-3xl bg-neutral-soft motion-reduce:animate-none" />}>
        <Invite params={params} />
      </Suspense>
    </main>
  );
}

async function Invite({ params }: Pick<PageProps<"/invite/[token]">, "params">) {
  const { token } = await params;
  const res = await api<InvitePreview>(`/invites/${encodeURIComponent(token)}`);

  if (!res.ok) {
    return (
      <div className="flex flex-col gap-4 rounded-3xl border-2 border-dashed border-border p-6">
        <p className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Invite</p>
        <h1 className="font-display text-4xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          This link doesn&apos;t work
        </h1>
        <p className="text-muted">
          {res.status === 404 ? res.error.message : "Something went wrong opening this invite. Try again in a moment."}
        </p>
        <Link href="/groups" className="font-semibold underline underline-offset-4">
          Go to your groups
        </Link>
      </div>
    );
  }

  const invite = res.data;
  return (
    <div className="drop-shadow-[0_18px_28px_rgb(22_27_51/0.12)]">
      <div className="ticket-h grid grid-cols-1 grid-rows-[auto_9.5rem] rounded-3xl bg-surface [--tear:calc(100%-9.5rem)]">
        <div className="flex flex-col gap-4 p-6">
          <p className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Invitation · Group trip</p>
          <div className="flex flex-col gap-2">
            <p className="text-muted">You&apos;re invited to join</p>
            <h1 className="font-display text-5xl leading-none font-semibold tracking-tight wrap-anywhere [font-variation-settings:'SOFT'_100,'WONK'_1]">
              {invite.groupName}
            </h1>
          </div>
          <dl className="grid grid-cols-2 gap-4 border-t-2 border-dashed border-border pt-4">
            <div>
              <dt className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Already aboard</dt>
              <dd className="font-mono font-bold">
                {invite.memberCount} {invite.memberCount === 1 ? "person" : "people"}
              </dd>
            </div>
            <div>
              <dt className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Link works until</dt>
              <dd className="font-mono font-bold">{formatDate(invite.expiresAt)}</dd>
            </div>
          </dl>
        </div>
        <div className="flex flex-col justify-center gap-3 border-t-2 border-dashed border-border p-6">
          <JoinButton token={token} />
          <p className="text-center text-sm text-muted">You&apos;ll log in or sign up first if you need to.</p>
        </div>
      </div>
    </div>
  );
}
