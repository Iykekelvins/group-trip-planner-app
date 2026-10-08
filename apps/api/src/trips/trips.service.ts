import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import {
  type ApiError,
  checkTransition,
  type CreateTrip,
  type TripActor,
  type TripDetail,
  type TripStatus,
  type TripSummary,
} from "@trip/shared";
import { and, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { tripOptions, trips, users } from "../db/schema.js";

export const tripNotFound = () =>
  new NotFoundException({ error: "not_found", message: "Trip not found" } satisfies ApiError);

const summaryColumns = {
  id: trips.id,
  title: trips.title,
  status: trips.status,
  destination: trips.destination,
  startsOn: trips.startsOn,
  endsOn: trips.endsOn,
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
    const check = checkTransition(trip.status, to, trip.actor);
    if (!check.ok && check.reason === "forbidden") {
      throw new ForbiddenException({ error: "forbidden", message: "Only the trip's organiser can do that" } satisfies ApiError);
    }
    if (!check.ok) throw conflict("invalid_transition", `A trip can't go from ${trip.status} to ${to}`);

    // 2. Preconditions that depend on the trip's data.
    if (to === "voting") await this.assertVotable(tripId);
    if (to === "confirmed") {
      // Confirming needs the chosen destination, dates and who's going: its own endpoint (next step).
      throw conflict("use_confirm", "Confirm a trip with the confirm action");
    }

    // 3. Compare-and-set: only flips the status if it's still what we checked. If another request
    //    changed it in between, nothing matches and we report a conflict instead of overwriting.
    const [updated] = await this.db
      .update(trips)
      .set({ status: to })
      .where(and(eq(trips.id, tripId), eq(trips.status, trip.status)))
      .returning({ id: trips.id });
    if (!updated) throw conflict("status_changed", "The trip changed while you were looking. Refresh and try again.");

    return this.get(groupId, tripId, userId);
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
        roughDates: trips.roughDates,
        estimatedCostPerPerson: trips.estimatedCostPerPerson,
      })
      .from(trips)
      .innerJoin(users, eq(users.id, trips.organiserId))
      // BOTH ids. The guard checked membership of groupId only; without the group filter, a member
      // of group A could read group B's trip by putting its id in group A's URL (IDOR).
      .where(and(eq(trips.id, tripId), eq(trips.groupId, groupId)));
    if (!row) throw tripNotFound();

    const { groupId: tripGroupId, description, roughDates, estimatedCostPerPerson, ...summary } = row;
    return {
      ...toSummary(summary),
      groupId: tripGroupId,
      description,
      roughDates,
      estimatedCostPerPerson,
      isOrganiser: row.organiserId === userId,
    };
  }
}
