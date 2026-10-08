import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import {
  type ApiError,
  type FundingPlan,
  planFunding,
  type TripStatus,
  todayIn,
  type UpdateMilestones,
  type UpdateSplit,
} from "@trip/shared";
import { asc, eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { fundingMilestones, tripBudgetItems, tripCustomShares, tripParticipants, trips, users } from "../db/schema.js";
import { TripsService } from "./trips.service.js";

// Deadlines are calendar days where the group lives. One time zone for the whole app in v1.
export const GROUP_TIME_ZONE = "Africa/Lagos";

const PLANNING: readonly TripStatus[] = ["idea", "voting", "confirmed"];

@Injectable()
export class FundingService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly trips: TripsService,
  ) {}

  // The split needs the people going, so it can only be set once the trip is confirmed.
  async setSplit(groupId: string, tripId: string, userId: string, input: UpdateSplit): Promise<FundingPlan> {
    await this.trips.planningChange(groupId, tripId, userId, ["confirmed"], async (tx) => {
      await tx.delete(tripCustomShares).where(eq(tripCustomShares.tripId, tripId));

      if (input.type === "custom") {
        // Must name exactly the people going, each once. (Whether the amounts add up to the budget
        // is the plan's job: the budget may still change.)
        const going = await tx
          .select({ userId: tripParticipants.userId })
          .from(tripParticipants)
          .where(eq(tripParticipants.tripId, tripId));
        const goingIds = new Set(going.map((p) => p.userId));
        const named = input.shares.map((s) => s.userId);
        if (new Set(named).size !== named.length || named.length !== goingIds.size || !named.every((id) => goingIds.has(id))) {
          throw new BadRequestException({
            error: "validation",
            message: "Some fields are invalid",
            issues: { shares: ["Give an amount for each person going, once each"] },
          } satisfies ApiError);
        }
        await tx.insert(tripCustomShares).values(input.shares.map((s) => ({ tripId, ...s })));
      }

      await tx.update(trips).set({ splitType: input.type }).where(eq(trips.id, tripId));
    });
    return this.getPlan(groupId, tripId, userId);
  }

  // Replaces the whole schedule (already checked as a whole by the schema).
  async setMilestones(groupId: string, tripId: string, userId: string, input: UpdateMilestones): Promise<FundingPlan> {
    await this.trips.planningChange(groupId, tripId, userId, PLANNING, async (tx) => {
      await tx.delete(fundingMilestones).where(eq(fundingMilestones.tripId, tripId));
      if (input.milestones.length > 0) {
        await tx.insert(fundingMilestones).values(input.milestones.map((m) => ({ tripId, ...m })));
      }
    });
    return this.getPlan(groupId, tripId, userId);
  }

  // The live preview: every share and schedule, plus what still blocks funding. Any member can see it.
  async getPlan(groupId: string, tripId: string, userId: string): Promise<FundingPlan> {
    await this.trips.findInGroup(groupId, tripId, userId);

    const [trip] = await this.db
      .select({ startsOn: trips.startsOn, splitType: trips.splitType })
      .from(trips)
      .where(eq(trips.id, tripId));
    if (!trip?.startsOn) {
      throw new ConflictException({
        error: "not_confirmed",
        message: "The funding plan is available once the trip is confirmed",
      } satisfies ApiError);
    }

    const [items, participants, customShares, milestones] = await Promise.all([
      this.db.select({ amount: tripBudgetItems.amount }).from(tripBudgetItems).where(eq(tripBudgetItems.tripId, tripId)),
      this.db
        .select({ userId: users.id, name: users.name })
        .from(tripParticipants)
        .innerJoin(users, eq(users.id, tripParticipants.userId))
        .where(eq(tripParticipants.tripId, tripId)),
      this.db
        .select({ userId: tripCustomShares.userId, amount: tripCustomShares.amount })
        .from(tripCustomShares)
        .where(eq(tripCustomShares.tripId, tripId)),
      this.db
        .select({
          id: fundingMilestones.id,
          label: fundingMilestones.label,
          dueOn: fundingMilestones.dueOn,
          cumulativeBps: fundingMilestones.cumulativeBps,
        })
        .from(fundingMilestones)
        .where(eq(fundingMilestones.tripId, tripId))
        .orderBy(asc(fundingMilestones.dueOn)),
    ]);

    return planFunding({
      total: items.reduce((sum, i) => sum + i.amount, 0),
      participants,
      splitType: trip.splitType,
      customShares,
      milestones,
      tripStartsOn: trip.startsOn,
      today: todayIn(GROUP_TIME_ZONE),
    });
  }
}
