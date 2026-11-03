import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  ApiError,
  CreateItineraryItem,
  ItineraryItem,
  TripStatus,
  UpdateItineraryItem,
} from "@trip/shared";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { itineraryItems, tripParticipants, trips } from "../db/schema.js";
import { TripsService } from "./trips.service.js";

// The trip hasn't finished or been cancelled (it also needs dates: checked below).
const EDITABLE: readonly TripStatus[] = ["planning", "funding", "funded", "ongoing"];

const itemNotFound = () =>
  new NotFoundException({ error: "not_found", message: "Itinerary item not found" } satisfies ApiError);

const toItem = (row: typeof itineraryItems.$inferSelect): ItineraryItem => ({
  id: row.id,
  day: row.day,
  // Postgres returns "14:30:00"; the API speaks "14:30".
  time: row.time?.slice(0, 5) ?? null,
  title: row.title,
  location: row.location,
  notes: row.notes,
});

@Injectable()
export class ItineraryService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly trips: TripsService,
  ) {}

  // Any group member can see the plan.
  async list(groupId: string, tripId: string, userId: string): Promise<ItineraryItem[]> {
    await this.trips.findInGroup(groupId, tripId, userId);
    const rows = await this.db
      .select()
      .from(itineraryItems)
      .where(eq(itineraryItems.tripId, tripId))
      // By day; all-day items first, then by time.
      .orderBy(asc(itineraryItems.day), sql`${itineraryItems.time} asc nulls first`, asc(itineraryItems.createdAt));
    return rows.map(toItem);
  }

  async add(groupId: string, tripId: string, userId: string, input: CreateItineraryItem): Promise<ItineraryItem> {
    const trip = await this.assertCanEdit(groupId, tripId, userId);
    assertDayInTrip(input.day, trip);
    const [row] = await this.db
      .insert(itineraryItems)
      .values({ tripId, createdBy: userId, ...input })
      .returning();
    return toItem(row!);
  }

  async update(
    groupId: string,
    tripId: string,
    itemId: string,
    userId: string,
    input: UpdateItineraryItem,
  ): Promise<ItineraryItem> {
    const trip = await this.assertCanEdit(groupId, tripId, userId);
    if (input.day) assertDayInTrip(input.day, trip);
    if (!z.uuid().safeParse(itemId).success) throw itemNotFound();
    const [row] = await this.db
      .update(itineraryItems)
      .set(input)
      // The item must belong to this trip, or it's "not found" (no editing other trips' plans).
      .where(and(eq(itineraryItems.id, itemId), eq(itineraryItems.tripId, tripId)))
      .returning();
    if (!row) throw itemNotFound();
    return toItem(row);
  }

  async remove(groupId: string, tripId: string, itemId: string, userId: string): Promise<void> {
    await this.assertCanEdit(groupId, tripId, userId);
    if (!z.uuid().safeParse(itemId).success) throw itemNotFound();
    const [row] = await this.db
      .delete(itineraryItems)
      .where(and(eq(itineraryItems.id, itemId), eq(itineraryItems.tripId, tripId)))
      .returning({ id: itineraryItems.id });
    if (!row) throw itemNotFound();
  }

  // Editing is for the organiser and the people going, while the trip has dates and isn't over.
  private async assertCanEdit(groupId: string, tripId: string, userId: string) {
    const trip = await this.trips.findInGroup(groupId, tripId, userId);

    if (trip.actor !== "organiser") {
      const [going] = await this.db
        .select({ userId: tripParticipants.userId })
        .from(tripParticipants)
        .where(and(eq(tripParticipants.tripId, tripId), eq(tripParticipants.userId, userId)));
      if (!going) {
        throw new ForbiddenException({
          error: "forbidden",
          message: "Only people going on the trip can edit the itinerary",
        } satisfies ApiError);
      }
    }

    if (!EDITABLE.includes(trip.status)) {
      throw new ConflictException({
        error: "itinerary_closed",
        message: "The itinerary can't be changed once the trip is over or cancelled",
      } satisfies ApiError);
    }

    const [dates] = await this.db
      .select({ startsOn: trips.startsOn, endsOn: trips.endsOn })
      .from(trips)
      .where(eq(trips.id, tripId));
    if (!dates?.startsOn || !dates.endsOn) {
      throw new ConflictException({ error: "no_dates", message: "Set the trip's dates first" } satisfies ApiError);
    }
    return { startsOn: dates.startsOn, endsOn: dates.endsOn };
  }
}

function assertDayInTrip(day: string, trip: { startsOn: string; endsOn: string }): void {
  // ISO dates compare correctly as strings.
  if (day < trip.startsOn || day > trip.endsOn) {
    throw new BadRequestException({
      error: "validation",
      message: "Some fields are invalid",
      issues: { day: [`Pick a day during the trip (${trip.startsOn} to ${trip.endsOn})`] },
    } satisfies ApiError);
  }
}
