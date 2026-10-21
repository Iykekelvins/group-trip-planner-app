import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  type ApiError,
  checkTransition,
  type ConfirmTrip,
  type CreateTrip,
  type TripActor,
  type TripDetail,
  type TripStatus,
  type TripSummary,
} from "@trip/shared";
import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, Tx } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { groupMembers, groups, ledgerEntries, tripOptions, tripParticipants, trips, users } from "../db/schema.js";
import { nairaText } from "../money/naira-text.js";

export const tripNotFound = () =>
  new NotFoundException({ error: "not_found", message: "Trip not found" } satisfies ApiError);

const summaryColumns = {
  id: trips.id,
  title: trips.title,
  status: trips.status,
  destination: trips.destination,
  startsOn: trips.startsOn,
  endsOn: trips.endsOn,
  roughDates: trips.roughDates,
  createdAt: trips.createdAt,
  organiserId: users.id,
  organiserName: users.name,
};

type SummaryRow = Omit<TripSummary, "organiser" | "createdAt"> & {
  createdAt: Date;
  organiserId: string;
  organiserName: string;
};

function toSummary({ organiserId, organiserName, createdAt, ...trip }: SummaryRow): TripSummary {
  return { ...trip, organiser: { id: organiserId, name: organiserName }, createdAt: createdAt.toISOString() };
}

const conflict = (error: string, message: string) => new ConflictException({ error, message } satisfies ApiError);
const statusChanged = () => conflict("status_changed", "The trip changed while you were looking. Refresh and try again.");

// Asks the state machine; turns its two kinds of "no" into 403 and 409.
function assertTransition(from: TripStatus, to: TripStatus, actor: TripActor): void {
  const check = checkTransition(from, to, actor);
  if (check.ok) return;
  if (check.reason === "forbidden") {
    throw new ForbiddenException({ error: "forbidden", message: "Only the trip's organiser can do that" } satisfies ApiError);
  }
  throw conflict("invalid_transition", `A trip can't go from ${from} to ${to}`);
}

@Injectable()
export class TripsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  // The one way to look up a trip for an action: scoped to the group (no IDOR), and tells you
  // whether the caller is its organiser.
  async findInGroup(groupId: string, tripId: string, userId: string) {
    if (!z.uuid().safeParse(tripId).success) throw tripNotFound();
    const [trip] = await this.db
      .select({ id: trips.id, status: trips.status, organiserId: trips.organiserId })
      .from(trips)
      .where(and(eq(trips.id, tripId), eq(trips.groupId, groupId)));
    if (!trip) throw tripNotFound();
    const actor: TripActor = trip.organiserId === userId ? "organiser" : "member";
    return { ...trip, actor };
  }

  async changeStatus(groupId: string, tripId: string, userId: string, to: TripStatus): Promise<TripDetail> {
    const trip = await this.findInGroup(groupId, tripId, userId);

    // 1. Is this a step that exists, and is it the caller's to take?
    assertTransition(trip.status, to, trip.actor);

    // 2. Preconditions that depend on the trip's data.
    if (to === "voting") await this.assertVotable(tripId);
    if (to === "confirmed") {
      // Confirming needs the chosen destination, dates and who's going: see confirm().
      throw conflict("use_confirm", "Confirm a trip with the confirm action");
    }
    if (to === "funding") {
      // Starting funding validates and freezes the plan: see FundingService.startFunding().
      throw conflict("use_start_funding", "Start funding with the start-funding action");
    }
    await this.db.transaction(async (tx) => {
      if (to === "cancelled") {
        // A trip still holding members' money can't be cancelled: it has to be paid back (and the
        // refunds recorded) first, or the money would be left with no record of it going back. The
        // trip lock is the one incoming payments take, so a payment can't land between this check
        // and the cancel.
        await tx.select({ id: trips.id }).from(trips).where(eq(trips.id, tripId)).for("no key update");
        const [{ held }] = (await tx
          .select({ held: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)` })
          .from(ledgerEntries)
          .where(eq(ledgerEntries.tripId, tripId))) as [{ held: string }];
        if (Number(held) !== 0) {
          throw conflict("holds_money", `The trip still holds ${nairaText(Number(held))}. Refund everyone first, then cancel it.`);
        }
      }

      // 3. Compare-and-set: only flips the status if it's still what we checked. If another request
      //    changed it in between, nothing matches and we report a conflict instead of overwriting.
      const [updated] = await tx
        .update(trips)
        .set({ status: to })
        .where(and(eq(trips.id, tripId), eq(trips.status, trip.status)))
        .returning({ id: trips.id });
      if (!updated) throw statusChanged();
    });

    return this.get(groupId, tripId, userId);
  }

  async confirm(groupId: string, tripId: string, userId: string, input: ConfirmTrip): Promise<TripDetail> {
    const trip = await this.findInGroup(groupId, tripId, userId);
    assertTransition(trip.status, "confirmed", trip.actor);
    const { participantIds, ...final } = input;

    await this.db.transaction(async (tx) => {
      // FOR SHARE: "I'm relying on this group's membership; don't change it until I'm done."
      // Membership changes take FOR UPDATE on this row, so they wait, and nobody can leave
      // between our membership check and our insert.
      await tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId)).for("share");
      await this.assertAllMembers(tx, groupId, participantIds);

      // Compare-and-set inside the transaction: if the status moved on, nothing is saved at all.
      const [updated] = await tx
        .update(trips)
        .set({ status: "confirmed", ...final })
        .where(and(eq(trips.id, tripId), eq(trips.status, trip.status)))
        .returning({ id: trips.id });
      if (!updated) throw statusChanged();

      await tx.insert(tripParticipants).values(participantIds.map((id) => ({ tripId, userId: id })));
    });

    return this.get(groupId, tripId, userId);
  }

  // Runs an organiser's planning change (budget, who's going) inside one transaction that holds:
  //   1. the group row FOR SHARE: membership can't change underneath us;
  //   2. the trip row FOR UPDATE: starting funding takes this same lock before freezing shares,
  //      so a plan can't change in the middle of being frozen.
  // The status is re-checked INSIDE the locks. Locks are always taken group-then-trip, everywhere,
  // so two transactions can never each hold one and wait for the other (a deadlock).
  async planningChange<T>(
    groupId: string,
    tripId: string,
    userId: string,
    allowed: readonly TripStatus[],
    change: (tx: Tx) => Promise<T>,
  ): Promise<T> {
    if (!z.uuid().safeParse(tripId).success) throw tripNotFound();
    return this.db.transaction(async (tx) => {
      await tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId)).for("share");
      const [trip] = await tx
        .select({ status: trips.status, organiserId: trips.organiserId })
        .from(trips)
        .where(and(eq(trips.id, tripId), eq(trips.groupId, groupId)))
        // NO KEY UPDATE, not UPDATE: still makes planning changes take turns, but doesn't block (or
        // deadlock with) other transactions merely inserting rows that point at this trip.
        .for("no key update");
      if (!trip) throw tripNotFound();
      if (trip.organiserId !== userId) {
        throw new ForbiddenException({ error: "forbidden", message: "Only the trip's organiser can do that" } satisfies ApiError);
      }
      if (!allowed.includes(trip.status)) {
        throw conflict("plan_locked", `This can't be changed while the trip is ${trip.status}`);
      }
      return change(tx);
    });
  }

  // Replaces who's going. Only while confirmed: once funding starts, shares are frozen from this list.
  async updateParticipants(groupId: string, tripId: string, userId: string, participantIds: string[]): Promise<TripDetail> {
    await this.planningChange(groupId, tripId, userId, ["confirmed"], async (tx) => {
      await this.assertAllMembers(tx, groupId, participantIds);
      await tx.delete(tripParticipants).where(eq(tripParticipants.tripId, tripId));
      await tx.insert(tripParticipants).values(participantIds.map((id) => ({ tripId, userId: id })));
    });
    return this.get(groupId, tripId, userId);
  }

  private async assertAllMembers(tx: Tx, groupId: string, userIds: string[]): Promise<void> {
    const members = await tx
      .select({ userId: groupMembers.userId })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), inArray(groupMembers.userId, userIds)));
    if (members.length !== userIds.length) {
      throw new BadRequestException({
        error: "validation",
        message: "Some fields are invalid",
        issues: { participantIds: ["Everyone going must be a member of the group"] },
      } satisfies ApiError);
    }
  }

  // Voting needs something to choose between: at least two options of the same kind.
  private async assertVotable(tripId: string): Promise<void> {
    const counts = await this.db
      .select({ kind: tripOptions.kind, total: count() })
      .from(tripOptions)
      .where(eq(tripOptions.tripId, tripId))
      .groupBy(tripOptions.kind);
    if (!counts.some((c) => c.total >= 2)) {
      throw conflict("not_enough_options", "Add at least two destinations or two date options to vote on");
    }
  }

  // Any member can post an idea; they become its organiser.
  async create(groupId: string, userId: string, input: CreateTrip): Promise<TripDetail> {
    const [trip] = await this.db
      .insert(trips)
      .values({ groupId, organiserId: userId, ...input })
      .returning({ id: trips.id });
    return this.get(groupId, trip!.id, userId);
  }

  async listForGroup(groupId: string): Promise<TripSummary[]> {
    const rows = await this.db
      .select(summaryColumns)
      .from(trips)
      .innerJoin(users, eq(users.id, trips.organiserId))
      .where(eq(trips.groupId, groupId))
      .orderBy(desc(trips.createdAt));
    return rows.map(toSummary);
  }

  async get(groupId: string, tripId: string, userId: string): Promise<TripDetail> {
    if (!z.uuid().safeParse(tripId).success) throw tripNotFound();
    const [row] = await this.db
      .select({
        ...summaryColumns,
        groupId: trips.groupId,
        description: trips.description,
        estimatedCostPerPerson: trips.estimatedCostPerPerson,
      })
      .from(trips)
      .innerJoin(users, eq(users.id, trips.organiserId))
      // BOTH ids. The guard checked membership of groupId only; without the group filter, a member
      // of group A could read group B's trip by putting its id in group A's URL (IDOR).
      .where(and(eq(trips.id, tripId), eq(trips.groupId, groupId)));
    if (!row) throw tripNotFound();

    const participants = await this.db
      .select({ id: users.id, name: users.name })
      .from(tripParticipants)
      .innerJoin(users, eq(users.id, tripParticipants.userId))
      .where(eq(tripParticipants.tripId, tripId))
      .orderBy(asc(users.name));

    const { groupId: tripGroupId, description, estimatedCostPerPerson, ...summary } = row;
    return {
      ...toSummary(summary),
      groupId: tripGroupId,
      description,
      estimatedCostPerPerson,
      isOrganiser: row.organiserId === userId,
      participants,
    };
  }
}
