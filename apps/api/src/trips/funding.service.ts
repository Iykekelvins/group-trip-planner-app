import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import {
  type ApiError,
  type FundingPlan,
  type FundingPlanInput,
  budgetSums,
  type FundingProgress,
  FULL_BPS,
  planFunding,
  scheduleFor,
  type TripStatus,
  todayIn,
  tripProgress,
  type UpdateSplit,
} from "@trip/shared";
import { asc, eq, sql } from "drizzle-orm";
import type { Db, Tx } from "../db/client.js";
import { DB } from "../db/db.module.js";
import {
  fundingMilestones,
  ledgerEntries,
  tripBudgetItems,
  tripCustomShares,
  tripParticipants,
  trips,
  tripShares,
  users,
} from "../db/schema.js";
import { towardShare } from "../money/toward-share.js";
import { GROUP_TIME_ZONE, TripsService, tripNotFound } from "./trips.service.js";

export { GROUP_TIME_ZONE };

const PLANNING: readonly TripStatus[] = ["planning"];

// A trip cancelled while it was still being planned: it never had a funding plan to show.
const neverFunded = () =>
  new ConflictException({ error: "not_funding", message: "Funding never started for this trip" } satisfies ApiError);

@Injectable()
export class FundingService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly trips: TripsService,
  ) {}

  // How the budget is divided among the people going. Until funding starts.
  async setSplit(groupId: string, tripId: string, userId: string, input: UpdateSplit): Promise<FundingPlan> {
    await this.trips.planningChange(groupId, tripId, userId, PLANNING, async (tx) => {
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

  // The one day everyone's full share is due by: stored as the trip's only milestone, at 100%.
  // It needs the trip's dates first, since it has to fall before the trip starts. (Whether it does,
  // and isn't already past, is the plan's job: it shows as a problem.)
  async setPayBy(groupId: string, tripId: string, userId: string, payBy: string): Promise<FundingPlan> {
    await this.trips.planningChange(groupId, tripId, userId, PLANNING, async (tx) => {
      const [trip] = await tx.select({ startsOn: trips.startsOn }).from(trips).where(eq(trips.id, tripId));
      if (!trip?.startsOn) {
        throw new ConflictException({ error: "no_dates", message: "Set the trip's dates first" } satisfies ApiError);
      }
      await tx.delete(fundingMilestones).where(eq(fundingMilestones.tripId, tripId));
      await tx.insert(fundingMilestones).values({ tripId, label: "Pay by", dueOn: payBy, cumulativeBps: FULL_BPS });
    });
    return this.getPlan(groupId, tripId, userId);
  }

  // Freezes everyone's share and moves the trip to "funding". Under the same trip lock as every
  // planning edit, and the plan is worked out from inside this transaction, so what gets checked
  // is exactly what gets frozen: no budget edit can slip in between.
  async startFunding(groupId: string, tripId: string, userId: string): Promise<FundingPlan> {
    await this.trips.planningChange(groupId, tripId, userId, PLANNING, async (tx) => {
      const plan = planFunding(await this.loadInputs(tx, tripId));
      if (plan.problems.length > 0) {
        throw new ConflictException({
          error: "plan_not_ready",
          message: "Fix the funding plan before starting funding",
          issues: { plan: plan.problems.map((p) => p.code) },
        } satisfies ApiError);
      }

      await tx.insert(tripShares).values(plan.shares.map((s) => ({ tripId, userId: s.userId, amount: s.amount })));
      await tx.update(trips).set({ status: "funding" }).where(eq(trips.id, tripId));
    });
    return this.getPlan(groupId, tripId, userId);
  }

  // Any member can see the plan. While planning it's a live preview; once funding has started
  // it's read from the frozen shares (and never shows problems again: a deadline passing later
  // doesn't make an already-started plan "invalid").
  async getPlan(groupId: string, tripId: string, userId: string): Promise<FundingPlan> {
    const trip = await this.trips.findInGroup(groupId, tripId, userId);
    if (PLANNING.includes(trip.status)) return planFunding(await this.loadInputs(this.db, tripId));
    return this.frozenPlan(tripId);
  }

  // Where everyone stands, once funding has started. Every number comes from the ledger. Any member can see it.
  async getProgress(groupId: string, tripId: string, userId: string): Promise<FundingProgress> {
    const trip = await this.trips.findInGroup(groupId, tripId, userId);
    if (PLANNING.includes(trip.status)) {
      throw new ConflictException({ error: "not_funding", message: "Funding hasn't started for this trip" } satisfies ApiError);
    }

    const [shares, milestones, paid, pot] = await Promise.all([
      this.db
        .select({ userId: users.id, name: users.name, amount: tripShares.amount })
        .from(tripShares)
        .innerJoin(users, eq(users.id, tripShares.userId))
        .where(eq(tripShares.tripId, tripId)),
      this.loadMilestones(this.db, tripId),
      // Each member's payments toward their share, and what's been paid back to them.
      this.db
        .select({
          userId: ledgerEntries.userId,
          paid: sql<string>`coalesce(sum(${ledgerEntries.amount}) filter (where ${towardShare}), 0)`,
          refunded: sql<string>`coalesce(-sum(${ledgerEntries.amount}) filter (where ${ledgerEntries.kind} = 'refund'), 0)`,
        })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.tripId, tripId))
        .groupBy(ledgerEntries.userId),
      this.db
        .select({
          received: sql<string>`coalesce(sum(${ledgerEntries.amount}) filter (where ${ledgerEntries.kind} = 'contribution'), 0)`,
          fees: sql<string>`coalesce(-sum(${ledgerEntries.amount}) filter (where ${ledgerEntries.kind} = 'processing_fee'), 0)`,
          spent: sql<string>`coalesce(-sum(${ledgerEntries.amount}) filter (where ${ledgerEntries.kind} = 'spend'), 0)`,
          refunded: sql<string>`coalesce(-sum(${ledgerEntries.amount}) filter (where ${ledgerEntries.kind} = 'refund'), 0)`,
          held: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)`,
        })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.tripId, tripId)),
    ]);
    // A cancelled trip that never reached funding has nothing to show.
    if (shares.length === 0) throw neverFunded();

    // sum() over bigint comes back as a string; trip amounts always fit a JS number exactly.
    const people = paid.filter((p) => p.userId);
    const paidByUser = new Map(people.map((p) => [p.userId!, Number(p.paid)]));
    const refundedByUser = new Map(people.map((p) => [p.userId!, Number(p.refunded)]));
    return {
      ...tripProgress({ shares, milestones, paidByUser, refundedByUser, today: todayIn(GROUP_TIME_ZONE) }),
      pot: {
        received: Number(pot[0]!.received),
        fees: Number(pot[0]!.fees),
        spent: Number(pot[0]!.spent),
        refunded: Number(pot[0]!.refunded),
        held: Number(pot[0]!.held),
      },
    };
  }

  private async frozenPlan(tripId: string): Promise<FundingPlan> {
    const [[trip], shares, milestones] = await Promise.all([
      this.db.select({ splitType: trips.splitType }).from(trips).where(eq(trips.id, tripId)),
      this.db
        .select({ userId: users.id, name: users.name, amount: tripShares.amount })
        .from(tripShares)
        .innerJoin(users, eq(users.id, tripShares.userId))
        .where(eq(tripShares.tripId, tripId))
        .orderBy(asc(users.name)),
      this.loadMilestones(this.db, tripId),
    ]);
    // A cancelled trip that never reached funding has no frozen shares and no plan to show.
    if (shares.length === 0) throw neverFunded();

    return {
      total: shares.reduce((sum, s) => sum + s.amount, 0),
      splitType: trip!.splitType,
      milestones,
      payBy: milestones.at(-1)?.dueOn ?? null,
      shares: shares.map((s) => ({ ...s, schedule: scheduleFor(s.amount, milestones) })),
      customShares: [],
      problems: [],
      locked: true,
    };
  }

  // Everything planFunding needs, read through `q`: the pool for previews, or the start-funding
  // transaction so the freeze sees exactly what it checked.
  // One query at a time, NOT Promise.all: a transaction is a single connection, which can only run
  // one query at a time (pg queues overlapping ones today, and pg 9 will refuse them).
  private async loadInputs(q: Db | Tx, tripId: string): Promise<FundingPlanInput> {
    const [trip] = await q
      .select({ startsOn: trips.startsOn, splitType: trips.splitType })
      .from(trips)
      .where(eq(trips.id, tripId));
    if (!trip) throw tripNotFound();
    const items = await q
      .select({ amount: tripBudgetItems.amount, per: tripBudgetItems.per })
      .from(tripBudgetItems)
      .where(eq(tripBudgetItems.tripId, tripId));
    const participants = await q
      .select({ userId: users.id, name: users.name })
      .from(tripParticipants)
      .innerJoin(users, eq(users.id, tripParticipants.userId))
      .where(eq(tripParticipants.tripId, tripId));
    const customShares = await q
      .select({ userId: tripCustomShares.userId, amount: tripCustomShares.amount })
      .from(tripCustomShares)
      .where(eq(tripCustomShares.tripId, tripId));
    const milestones = await this.loadMilestones(q, tripId);

    return {
      ...budgetSums(items),
      participants,
      splitType: trip.splitType,
      customShares,
      milestones,
      tripStartsOn: trip.startsOn,
      today: todayIn(GROUP_TIME_ZONE),
    };
  }

  private loadMilestones(q: Db | Tx, tripId: string) {
    return q
      .select({
        id: fundingMilestones.id,
        label: fundingMilestones.label,
        dueOn: fundingMilestones.dueOn,
        cumulativeBps: fundingMilestones.cumulativeBps,
      })
      .from(fundingMilestones)
      .where(eq(fundingMilestones.tripId, tripId))
      .orderBy(asc(fundingMilestones.dueOn));
  }
}
