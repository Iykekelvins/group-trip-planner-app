import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { ApiError, CreateTrip, TripDetail, TripSummary } from "@trip/shared";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { trips, users } from "../db/schema.js";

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

@Injectable()
export class TripsService {
  constructor(@Inject(DB) private readonly db: Db) {}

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
