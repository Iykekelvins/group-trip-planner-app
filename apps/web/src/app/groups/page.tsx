import type { GroupSummary } from "@trip/shared";
import type { Metadata } from "next";
import { Suspense } from "react";
import { apiAsUser, currentUser } from "@/lib/auth";
import { GroupTicket } from "./group-ticket";
import { NewGroupForm } from "./new-group-form";
import { OrganiserInterest } from "./organiser-interest";

export const metadata: Metadata = { title: "Your groups" };

export default function GroupsPage() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-10 sm:px-6 md:py-14">
      <div className="flex flex-col gap-3">
        <p className="font-mono text-xs font-bold tracking-[0.2em] text-on-accent-soft uppercase">Your groups</p>
        <h1 className="font-display text-5xl leading-none font-semibold tracking-tight [font-variation-settings:'SOFT'_100,'WONK'_1]">
          Who are you travelling with?
        </h1>
      </div>
      {/* The list is per user and per request, so it streams in behind a placeholder. */}
      <Suspense fallback={<GroupsPlaceholder />}>
        <GroupList />
      </Suspense>
    </div>
  );
}

async function GroupList() {
  const [res, me] = await Promise.all([apiAsUser<GroupSummary[]>("/groups"), currentUser()]);
  if (!res.ok) {
    return (
      <p role="alert" className="rounded-2xl bg-danger-soft px-5 py-4 font-medium text-on-danger-soft">
        {res.error.message ?? "Couldn't load your groups."} Try reloading the page.
      </p>
    );
  }

  const groups = res.data;
  return (
    <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
      {groups.length === 0 && (
        <div className="flex flex-col gap-3 md:col-span-2">
          <p className="text-lg text-muted">
            {me.canCreateGroups
              ? "No groups yet. Start one for the people you travel with, then invite them with a link."
              : "No groups yet. Got an invite link from a friend? Open it to join their group."}
          </p>
        </div>
      )}
      {/* Groups are invite-only (the API's GROUP_CREATORS): only those on the list can start one.
          Everyone else gets why, and a way to ask. */}
      {me.canCreateGroups ? (
        <NewGroupForm first={groups.length === 0} />
      ) : (
        <OrganiserInterest alreadyAsked={me.wantsToOrganise} />
      )}
      {groups.map((g) => (
        <GroupTicket key={g.id} group={g} />
      ))}
    </div>
  );
}

function GroupsPlaceholder() {
  return (
    <div className="grid gap-6 md:grid-cols-2" aria-hidden="true">
      {[0, 1].map((i) => (
        <div key={i} className="h-44 animate-pulse rounded-3xl bg-neutral-soft motion-reduce:animate-none" />
      ))}
    </div>
  );
}
