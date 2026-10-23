import {
  availableTransitions,
  type Budget as BudgetData,
  type FundingPlan,
  type FundingProgress,
  type GroupDetail,
  type ItineraryItem,
  type Refund,
  type Spend,
  type TripDetail,
  type TripOption,
} from "@trip/shared";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Stamp } from "@/components/stamp";
import { apiAsUser, currentUser } from "@/lib/auth";
import { formatDateRange, formatNaira } from "@/lib/format";
import { TRIP_STATUS } from "@/lib/trip-status";
import { Ballot, leadersOf } from "./ballot";
import { Budget } from "./budget";
import { ConfirmForm } from "./confirm-form";
import { Deadlines } from "./deadlines";
import { FundingReadiness } from "./funding-readiness";
import { GoingForm } from "./going-form";
import { Itinerary } from "./itinerary";
import { Progress } from "./progress";
import { Refunds } from "./refunds";
import { Spending } from "./spending";
import { TripStep } from "./trip-step";
import { OpenVoting } from "./controls";
import { Split } from "./split";
import { resolveTab, type TripTab, TripTabs } from "./tabs";

export const metadata: Metadata = { title: "Trip" };

// One trip. While it's being decided (idea, voting): the ballots for where and when, and for the
// organiser, the form that confirms it. Once it's confirmed, three tabs: the day-by-day plan; the
// money (budget, who pays what and by when, then funding and spending); and who's going.
export default function TripPage({ params, searchParams }: PageProps<"/groups/[groupId]/trips/[tripId]">) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6 md:py-12">
      <Suspense fallback={<div className="h-72 animate-pulse rounded-3xl bg-neutral-soft motion-reduce:animate-none" />}>
        <Trip params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function clearLeader(options: TripOption[]) {
  const leaders = leadersOf(options);
  return leaders.length === 1 ? leaders[0] : undefined;
}

async function Trip({ params, searchParams }: PageProps<"/groups/[groupId]/trips/[tripId]">) {
  const { groupId, tripId } = await params;
  const { tab: requestedTab } = await searchParams;
  const path = `/groups/${encodeURIComponent(groupId)}/trips/${encodeURIComponent(tripId)}`;
  const [res, optionsRes, budgetRes, me] = await Promise.all([
    apiAsUser<TripDetail>(path),
    apiAsUser<TripOption[]>(`${path}/options`),
    apiAsUser<BudgetData>(`${path}/budget`),
    currentUser(),
  ]);
  if (!res.ok) {
    // Not a trip in a group this person belongs to (or a malformed id).
    if (res.status === 404 || res.status === 400) notFound();
    return (
      <p role="alert" className="rounded-2xl bg-danger-soft px-5 py-4 font-medium text-on-danger-soft">
        {res.error.message ?? "Couldn't load this trip."} Try reloading the page.
      </p>
    );
  }

  const trip = res.data;
  const options = optionsRes.ok ? optionsRes.data : [];
  const status = TRIP_STATUS[trip.status];
  const deciding = trip.status === "idea" || trip.status === "voting";
  const when = trip.startsOn && trip.endsOn ? formatDateRange(trip.startsOn, trip.endsOn) : trip.roughDates;

  // Only the organiser picks who's going (when confirming, and after until funding starts), so
  // only they need the group's member list.
  const canConfirm = trip.isOrganiser && deciding;
  const canChangeGoing = trip.isOrganiser && trip.status === "confirmed";
  // The funding plan needs firm dates and people, so it exists from confirmation on.
  // Progress exists once funding has started (a trip cancelled before then has none).
  const funding = !deciding && trip.status !== "confirmed";
  // Spends are recorded while the trip holds money, by the group's organisers (the API's rule).
  const spendable = trip.status === "funding" || trip.status === "funded" || trip.status === "ongoing";
  const [groupRes, planRes, progressRes, spendsRes, itineraryRes, refundsRes] = await Promise.all([
    canConfirm || canChangeGoing || funding ? apiAsUser<GroupDetail>(`/groups/${encodeURIComponent(trip.groupId)}`) : null,
    deciding ? null : apiAsUser<FundingPlan>(`${path}/funding`),
    funding ? apiAsUser<FundingProgress>(`${path}/funding/progress`) : null,
    funding ? apiAsUser<Spend[]>(`${path}/spending`) : null,
    // The plan needs the trip's dates, so it exists from confirmation on.
    deciding ? null : apiAsUser<ItineraryItem[]>(`${path}/itinerary`),
    funding ? apiAsUser<Refund[]>(`${path}/refunds`) : null,
  ]);
  const members = groupRes?.ok ? groupRes.data.members : [];
  const isGroupOrganiser = groupRes?.ok === true && groupRes.data.myRole === "admin";
  const canRecordSpend = spendable && isGroupOrganiser;
  // The organiser's one-way moves from here (opening voting, confirming and starting funding have
  // their own forms above). Cancelling waits while the trip holds money: refunds come later.
  // The organiser and the people going edit the plan, until the trip's over (the API's rule).
  const canEditPlan =
    ["confirmed", "funding", "funded", "ongoing"].includes(trip.status) &&
    (trip.isOrganiser || trip.participants.some((p) => p.id === me.id));
  const moves = trip.isOrganiser ? availableTransitions(trip.status, "organiser") : [];
  const held = progressRes?.ok ? progressRes.data.pot.held : 0;
  // Pre-fill with a clear leader on each ballot. A tie or no votes: left for the organiser to
  // decide (the idea's rough destination, if it had one, stands in for the place).
  const place = clearLeader(options.filter((o) => o.kind === "destination"));
  const dates = clearLeader(options.filter((o) => o.kind === "dates"));
  // Once confirmed (it has dates), the page splits into tabs: plan, money, people. While it's being
  // decided, or if it was cancelled before that, it's short enough to stay one page.
  const tabbed = !deciding && trip.startsOn !== null;
  const tab = resolveTab(requestedTab, trip.status);
  const show = (section: TripTab) => !tabbed || tab === section;

  const prefill = {
    destination: place?.label ?? trip.destination ?? "",
    startsOn: dates?.startsOn ?? "",
    endsOn: dates?.endsOn ?? "",
  };

  return (
    <>
      <Link
        href={`/groups/${trip.groupId}`}
        className="inline-flex items-center gap-2 self-start font-mono text-xs font-bold tracking-widest text-muted uppercase transition-colors hover:text-text"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to the group
      </Link>

      {/* The trip as a ticket: the essentials on the main part, the organiser on the stub. */}
      <header className="drop-shadow-[0_18px_28px_rgb(22_27_51/0.1)]">
        <div className="ticket-h grid grid-cols-1 grid-rows-[auto_3.5rem] rounded-3xl bg-surface [--tear:calc(100%-3.5rem)]">
          <div className="flex flex-col gap-5 p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 flex-col gap-2">
                <p className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Trip</p>
                <h1 className="font-display text-4xl leading-none font-semibold tracking-tight wrap-anywhere [font-variation-settings:'SOFT'_100,'WONK'_1] sm:text-5xl">
                  {trip.title}
                </h1>
              </div>
              <Stamp tone={status.tone} tilt={-6} className="mt-1 shrink-0">
                {status.label}
              </Stamp>
            </div>
            {trip.description && <p className="max-w-2xl text-muted">{trip.description}</p>}
            <dl className="grid grid-cols-2 gap-4 border-t-2 border-dashed border-border pt-4 sm:grid-cols-3">
              <div>
                <dt className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Where</dt>
                <dd className="font-semibold wrap-anywhere">{trip.destination ?? "To be decided"}</dd>
              </div>
              <div>
                <dt className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">When</dt>
                <dd className="font-semibold">{when ?? "To be decided"}</dd>
              </div>
              <div>
                <dt className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Rough cost each</dt>
                <dd className="font-mono font-bold">
                  {trip.estimatedCostPerPerson === null ? "Not set" : formatNaira(trip.estimatedCostPerPerson)}
                </dd>
              </div>
            </dl>
          </div>
          <p className="flex items-center border-t-2 border-dashed border-border px-6 font-mono text-xs tracking-widest text-muted uppercase sm:px-8">
            Organised by {trip.isOrganiser ? "you" : trip.organiser.name}
          </p>
        </div>
      </header>

      {(moves.includes("ongoing") || moves.includes("completed")) && (
        <section aria-labelledby="stage-heading" className="flex flex-col gap-3 rounded-3xl border-2 border-primary bg-surface p-5 sm:p-6">
          <h2 id="stage-heading" className="font-display text-2xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
            {moves.includes("ongoing") ? "Ready when you are" : "Enjoying the trip?"}
          </h2>
          <p className="max-w-2xl text-muted">
            {moves.includes("ongoing")
              ? "When you set off, mark the trip as started so everyone knows it's happening."
              : "When you're all back home, mark the trip as finished."}
          </p>
          {moves.includes("ongoing") ? (
            <TripStep
              groupId={trip.groupId}
              tripId={trip.id}
              to="ongoing"
              label="Mark the trip as started"
              question="Mark the trip as started? It can't be cancelled after this."
              yes="Yes, we're off"
            />
          ) : (
            <TripStep
              groupId={trip.groupId}
              tripId={trip.id}
              to="completed"
              label="Mark the trip as finished"
              question="Mark the trip as finished? No more spending can be recorded after this."
              yes="Yes, we're back"
            />
          )}
        </section>
      )}

      {tabbed && <TripTabs href={`/groups/${trip.groupId}/trips/${trip.id}`} current={tab} />}

      {show("money") && progressRes?.ok && (
        <Progress
          progress={progressRes.data}
          myId={me.id}
          collecting={trip.status === "funding"}
          // A fresh key each time the page renders: one "Pay" attempt (see startPayment).
          pay={trip.status === "funding" ? { groupId: trip.groupId, tripId: trip.id, attemptKey: crypto.randomUUID() } : null}
        />
      )}

      {show("money") && spendsRes?.ok && (
        <Spending
          spends={spendsRes.data}
          record={
            canRecordSpend && progressRes?.ok
              ? {
                  groupId: trip.groupId,
                  tripId: trip.id,
                  held: formatNaira(progressRes.data.pot.held),
                  milestones: progressRes.data.milestones.map((m) => ({ id: m.milestoneId, label: m.label })),
                }
              : null
          }
        />
      )}

      {deciding && (
        <section aria-labelledby="decide-heading" className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h2 id="decide-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
              {trip.status === "voting" ? "Voting is open" : "Decide together"}
            </h2>
            <p className="max-w-2xl text-muted">
              {trip.status === "voting"
                ? "Vote for every option that works for you. You can change your mind until the organiser confirms the trip."
                : "Anyone can suggest destinations and dates. When there are a few to choose from, the organiser opens voting."}
            </p>
          </div>

          {trip.isOrganiser && trip.status === "idea" && <OpenVoting groupId={trip.groupId} tripId={trip.id} />}

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <Ballot
              groupId={trip.groupId}
              tripId={trip.id}
              status={trip.status}
              kind="destination"
              title="Where to?"
              options={options.filter((o) => o.kind === "destination")}
            />
            <Ballot
              groupId={trip.groupId}
              tripId={trip.id}
              status={trip.status}
              kind="dates"
              title="When?"
              options={options.filter((o) => o.kind === "dates")}
            />
          </div>

          {canConfirm && members.length > 0 && (
            <ConfirmForm
              // A fresh form when the leaders change, so the pre-fill follows the votes.
              key={`${prefill.destination}|${prefill.startsOn}|${prefill.endsOn}`}
              groupId={trip.groupId}
              tripId={trip.id}
              prefill={prefill}
              members={members}
              myId={trip.organiser.id}
            />
          )}
        </section>
      )}

      {show("money") && refundsRes?.ok && progressRes?.ok && (
        <Refunds
          refunds={refundsRes.data}
          record={
            // Refunds can be recorded after the trip too (leftovers), while the trip holds money.
            isGroupOrganiser && trip.status !== "cancelled" && progressRes.data.pot.held > 0
              ? {
                  groupId: trip.groupId,
                  tripId: trip.id,
                  // What each person still has in the trip: the most they can be paid back (as the API checks).
                  people: progressRes.data.members
                    .map((m) => ({ id: m.userId, name: m.name, balance: m.paid - m.refunded }))
                    .filter((p) => p.balance > 0),
                }
              : null
          }
        />
      )}

      {show("people") && trip.participants.length > 0 && (
        <section aria-labelledby="going-heading" className="flex flex-col gap-3">
          <h2 id="going-heading" className="font-display text-3xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
            Who&apos;s going
          </h2>
          <ul className="flex flex-wrap gap-2">
            {trip.participants.map((p) => (
              <li key={p.id} className="rounded-full bg-primary-soft px-4 py-1.5 font-semibold text-on-primary-soft">
                {p.name}
              </li>
            ))}
          </ul>
          {canChangeGoing && members.length > 0 && (
            <GoingForm
              // A fresh (closed) form once the list changes.
              key={trip.participants.map((p) => p.id).join(",")}
              groupId={trip.groupId}
              tripId={trip.id}
              members={members}
              going={trip.participants.map((p) => p.id)}
              myId={trip.organiser.id}
            />
          )}
        </section>
      )}

      {show("plan") && itineraryRes?.ok && trip.startsOn && trip.endsOn && (
        <Itinerary
          groupId={trip.groupId}
          tripId={trip.id}
          startsOn={trip.startsOn}
          endsOn={trip.endsOn}
          items={itineraryRes.data}
          canEdit={canEditPlan}
        />
      )}

      {show("money") && budgetRes.ok && (
        <Budget groupId={trip.groupId} tripId={trip.id} status={trip.status} isOrganiser={trip.isOrganiser} budget={budgetRes.data} />
      )}

      {show("money") && planRes?.ok && (
        <Split
          // A fresh form when the plan changes (a save, a budget edit), so it starts from the new amounts.
          key={`${planRes.data.splitType}|${planRes.data.total}|${[...planRes.data.shares, ...planRes.data.customShares].map((s) => s.amount).join(",")}`}
          groupId={trip.groupId}
          tripId={trip.id}
          plan={planRes.data}
          people={trip.participants}
          canEdit={canChangeGoing}
          myId={me.id}
        />
      )}

      {show("money") && planRes?.ok && (
        <Deadlines
          // A fresh form once the saved deadlines change.
          key={planRes.data.milestones.map((m) => `${m.dueOn}:${m.cumulativeBps}:${m.label}`).join("|")}
          groupId={trip.groupId}
          tripId={trip.id}
          plan={planRes.data}
          tripStartsOn={trip.startsOn ?? ""}
          canEdit={canChangeGoing}
          myId={me.id}
        />
      )}

      {show("money") && planRes?.ok && canChangeGoing && <FundingReadiness groupId={trip.groupId} tripId={trip.id} plan={planRes.data} />}

      {moves.includes("cancelled") && (
        <div className="border-t-2 border-dashed border-border pt-6">
          {held !== 0 ? (
            <p className="max-w-2xl text-sm text-muted">
              The trip holds {formatNaira(held)}. Refund everyone first (
              <Link href={`/groups/${trip.groupId}/trips/${trip.id}?tab=money#refunds-heading`} className="underline underline-offset-4 hover:text-text">
                Refunds, on the Money tab
              </Link>
              ), then it can be cancelled.
            </p>
          ) : (
            <TripStep
              groupId={trip.groupId}
              tripId={trip.id}
              to="cancelled"
              label="Cancel this trip"
              question={`Cancel “${trip.title}”? Everyone in the group will see it as cancelled, and it can't be undone.`}
              yes="Yes, cancel the trip"
              danger
              quiet
            />
          )}
        </div>
      )}
    </>
  );
}
