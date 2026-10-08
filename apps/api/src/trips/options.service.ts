import { ConflictException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { ApiError, CreateTripOption, TripOption } from "@trip/shared";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { tripOptions, tripVotes, users } from "../db/schema.js";
import { TripsService } from "./trips.service.js";

const optionNotFound = () =>
  new NotFoundException({ error: "not_found", message: "Option not found" } satisfies ApiError);

@Injectable()
export class OptionsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly trips: TripsService,
  ) {}

  // Any member can suggest options until the trip is confirmed.
  async add(groupId: string, tripId: string, userId: string, input: CreateTripOption): Promise<TripOption> {
    const trip = await this.trips.findInGroup(groupId, tripId, userId);
    if (trip.status !== "idea" && trip.status !== "voting") {
      throw new ConflictException({
        error: "trip_not_open",
        message: "Options can only be added before the trip is confirmed",
      } satisfies ApiError);
    }

    const [option] = await this.db
      .insert(tripOptions)
      .values({ tripId, createdBy: userId, ...input })
      .returning();
    return { ...this.optionFields(option!), voteCount: 0, votedByMe: false, voters: [] };
  }

  async list(groupId: string, tripId: string, userId: string): Promise<TripOption[]> {
    await this.trips.findInGroup(groupId, tripId, userId);
    const options = await this.db
      .select()
      .from(tripOptions)
      .where(eq(tripOptions.tripId, tripId))
      .orderBy(asc(tripOptions.createdAt));
    if (options.length === 0) return [];

    const votes = await this.db
      .select({ optionId: tripVotes.optionId, id: users.id, name: users.name })
      .from(tripVotes)
      .innerJoin(users, eq(users.id, tripVotes.userId))
      .where(
        inArray(
          tripVotes.optionId,
          options.map((o) => o.id),
        ),
      )
      .orderBy(asc(tripVotes.createdAt));

    return options.map((option) => {
      const voters = votes.filter((v) => v.optionId === option.id).map(({ id, name }) => ({ id, name }));
      return {
        ...this.optionFields(option),
        voteCount: voters.length,
        votedByMe: voters.some((v) => v.id === userId),
        voters,
      };
    });
  }

  // Idempotent both ways: voting twice, or removing a vote you never cast, changes nothing.
  async vote(groupId: string, tripId: string, optionId: string, userId: string, inFavour: boolean): Promise<void> {
    const trip = await this.trips.findInGroup(groupId, tripId, userId);
    // The option must belong to THIS trip (which belongs to this group): no voting on another
    // trip's options through this trip's URL.
    if (!z.uuid().safeParse(optionId).success) throw optionNotFound();
    const [option] = await this.db
      .select({ id: tripOptions.id })
      .from(tripOptions)
      .where(and(eq(tripOptions.id, optionId), eq(tripOptions.tripId, trip.id)));
    if (!option) throw optionNotFound();

    if (trip.status !== "voting") {
      throw new ConflictException({ error: "voting_closed", message: "Voting isn't open for this trip" } satisfies ApiError);
    }

    if (inFavour) {
      await this.db.insert(tripVotes).values({ optionId, userId }).onConflictDoNothing();
    } else {
      await this.db.delete(tripVotes).where(and(eq(tripVotes.optionId, optionId), eq(tripVotes.userId, userId)));
    }
  }

  private optionFields(option: typeof tripOptions.$inferSelect) {
    return {
      id: option.id,
      kind: option.kind,
      label: option.label,
      startsOn: option.startsOn,
      endsOn: option.endsOn,
    };
  }
}
