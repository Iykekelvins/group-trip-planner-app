import type { GroupDetail, TripSummary } from "@trip/shared";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Stamp } from "@/components/stamp";
import { apiAsUser, currentUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { groupCode } from "../group-ticket";
import { InvitePanel } from "./invite-panel";
import { LeaveGroup, MemberActions } from "./member-actions";
import { NewTripForm } from "./new-trip-form";
import { TripTicket } from "./trip-ticket";

export const metadata: Metadata = { title: "Group" };

// One group: its trips, who's in it (a passenger manifest), and for organisers, the invite link.
// Non-members get the same 404 as a group that doesn't exist, as from the API.
export default function GroupPage({ params }: PageProps<"/groups/[groupId]">) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 md:py-12">
      <Link
        href="/groups"
        className="inline-flex items-center gap-2 self-start font-mono text-xs font-bold tracking-widest text-muted uppercase transition-colors hover:text-text"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Your groups
      </Link>
      {/* The group is per user and per request, so it streams in behind a placeholder. */}
      <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-neutral-soft motion-reduce:animate-none" />}>
        <Group params={params} />
      </Suspense>
    </div>
  );
}

async function Group({ params }: Pick<PageProps<"/groups/[groupId]">, "params">) {
  const { groupId } = await params;
  const path = `/groups/${encodeURIComponent(groupId)}`;
  const [res, tripsRes, me] = await Promise.all([
    apiAsUser<GroupDetail>(path),
    apiAsUser<TripSummary[]>(`${path}/trips`),
    currentUser(),
  ]);
  if (!res.ok) {
    // 404 (or a malformed id, 400): not a group this person can see.
    if (res.status === 404 || res.status === 400) notFound();
    return (
      <p role="alert" className="rounded-2xl bg-danger-soft px-5 py-4 font-medium text-on-danger-soft">
        {res.error.message ?? "Couldn't load this group."} Try reloading the page.
      </p>
    );
  }

  const group = res.data;
  const isOrganiser = group.myRole === "admin";

  return (
    <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col gap-8">
        <header className="flex flex-col gap-3">
          <p className="font-mono text-xs font-bold tracking-[0.2em] text-on-accent-soft uppercase">
            Group · {groupCode(group.id)}
          </p>
          <h1 className="font-display text-5xl leading-none font-semibold tracking-tight wrap-anywhere [font-variation-settings:'SOFT'_100,'WONK'_1]">
            {group.name}
          </h1>
          <p className="text-muted">
            Started {formatDate(group.createdAt)} · {group.memberCount} {group.memberCount === 1 ? "member" : "members"}
          </p>
        </header>

        <section aria-labelledby="trips-heading" className="flex flex-col gap-4">
          <h2 id="trips-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
            Trips
          </h2>
          {!tripsRes.ok ? (
            <p role="alert" className="rounded-2xl bg-danger-soft px-5 py-4 font-medium text-on-danger-soft">
              {tripsRes.error.message ?? "Couldn't load the trips."} Try reloading the page.
            </p>
          ) : (
            <>
              {/* The group's organisers add trips (they look after the money); everyone else asks one. */}
              {tripsRes.data.length === 0 && (
                <p className="text-muted">
                  {isOrganiser
                    ? "No trips yet. Agreed on one in your group chat? Add it here."
                    : "No trips yet. Agreed on one in your group chat? Ask an organiser to add it."}
                </p>
              )}
              {isOrganiser && (
                <NewTripForm groupId={group.id} open={tripsRes.data.length === 0} members={group.members} myId={me.id} />
              )}
              {tripsRes.data.length > 0 && (
                // Two across while this column is the full width; one across once the side panel sits beside it.
                <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-1">
                  {tripsRes.data.map((t) => (
                    <li key={t.id}>
                      <TripTicket groupId={group.id} trip={t} myId={me.id} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>

        {/* The members as a passenger manifest. */}
        <section aria-labelledby="manifest-heading" className="drop-shadow-[0_12px_18px_rgb(22_27_51/0.08)]">
          <div className="ticket-h grid grid-cols-1 grid-rows-[3.5rem_auto] rounded-3xl bg-surface [--tear:3.5rem]">
            <div className="flex items-center justify-between gap-3 px-5 sm:px-6">
              <h2 id="manifest-heading" className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">
                Passenger manifest
              </h2>
              <span className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">
                {String(group.memberCount).padStart(2, "0")} aboard
              </span>
            </div>
            <ol className="flex flex-col divide-y-2 divide-dashed divide-border border-t-2 border-dashed border-border">
              {group.members.map((m, i) => (
                <li key={m.id} className="flex items-start gap-4 px-5 py-4 sm:px-6">
                  <span className="w-6 shrink-0 pt-1 font-mono text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate font-semibold">
                      {m.name}
                      {m.id === me.id && <span className="font-normal text-muted"> (you)</span>}
                    </span>
                    <span className="font-mono text-xs text-muted">Joined {formatDate(m.joinedAt)}</span>
                    {/* Organisers manage members; other organisers (and you) can't be changed. */}
                    {isOrganiser && m.role === "member" && m.id !== me.id && (
                      <div className="mt-1">
                        <MemberActions groupId={group.id} userId={m.id} name={m.name} />
                      </div>
                    )}
                  </div>
                  {m.role === "admin" && (
                    <Stamp tone="accent" tilt={-5} className="mt-0.5">
                      Organiser
                    </Stamp>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>

      <aside className="flex flex-col gap-6">
        {isOrganiser ? (
          <InvitePanel groupId={group.id} groupName={group.name} />
        ) : (
          <p className="rounded-3xl border-2 border-dashed border-border p-5 text-muted sm:p-6">
            Want someone else along? Ask an organiser for an invite link.
          </p>
        )}
        <div className="px-1">
          <LeaveGroup groupId={group.id} onlyMember={group.memberCount === 1} />
        </div>
      </aside>
    </div>
  );
}
