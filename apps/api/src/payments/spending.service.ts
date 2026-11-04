import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import { type ApiError, type RecordSpend, type Spend, type TripStatus } from "@trip/shared";
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { fundingMilestones, ledgerEntries, trips, users } from "../db/schema.js";
import { nairaText } from "../money/naira-text.js";
import { TripsService } from "../trips/trips.service.js";

// While the trip holds money, and after it (receipts come in once everyone's home).
const SPENDABLE: readonly TripStatus[] = ["funding", "funded", "ongoing", "completed"];

@Injectable()
export class SpendingService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly trips: TripsService,
  ) {}

  // The group owner records money spent on the trip. It's a ledger entry like any other money fact:
  // permanent (a mistake is fixed with an adjustment, not an edit), and visible to the whole group.
  async record(groupId: string, tripId: string, userId: string, input: RecordSpend): Promise<Spend> {
    await this.trips.findInGroup(groupId, tripId, userId);

    const id = await this.db.transaction(async (tx) => {
      // The same trip lock incoming payments take: a spend and a credit can't interleave, so the
      // balance checked below is the real one when the spend is written.
      const [trip] = await tx
        .select({ status: trips.status })
        .from(trips)
        .where(eq(trips.id, tripId))
        .for("no key update");
      if (!trip || !SPENDABLE.includes(trip.status)) {
        throw new ConflictException({ error: "not_holding_money", message: "This trip isn't holding money to spend" } satisfies ApiError);
      }

      if (input.milestoneId) {
        const [milestone] = await tx
          .select({ id: fundingMilestones.id })
          .from(fundingMilestones)
          .where(and(eq(fundingMilestones.id, input.milestoneId), eq(fundingMilestones.tripId, tripId)));
        if (!milestone) throw invalid({ milestoneId: ["That milestone isn't part of this trip"] });
      }

      // Never spend more than the trip holds. The pot is shared (one Bachs balance for every trip),
      // so nothing else would stop one trip spending another trip's money.
      const [{ held }] = (await tx
        .select({ held: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)` })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.tripId, tripId))) as [{ held: string }];
      if (input.amount > Number(held)) {
        throw invalid({ amount: [`The trip holds ${nairaText(Number(held))}`] });
      }

      const [entry] = await tx
        .insert(ledgerEntries)
        .values({
          tripId,
          kind: "spend",
          amount: -input.amount,
          description: input.description,
          milestoneId: input.milestoneId,
          recordedBy: userId,
        })
        .returning({ id: ledgerEntries.id });
      return entry!.id;
    });

    const [spend] = await this.list(groupId, tripId, userId, id);
    return spend!;
  }

  // Any member can see what was spent: that's the group's transparency.
  async list(groupId: string, tripId: string, userId: string, onlyId?: string): Promise<Spend[]> {
    await this.trips.findInGroup(groupId, tripId, userId);
    const rows = await this.db
      .select({
        id: ledgerEntries.id,
        amount: ledgerEntries.amount,
        description: ledgerEntries.description,
        milestoneId: fundingMilestones.id,
        milestoneLabel: fundingMilestones.label,
        recordedById: users.id,
        recordedByName: users.name,
        recordedAt: ledgerEntries.createdAt,
      })
      .from(ledgerEntries)
      .innerJoin(users, eq(users.id, ledgerEntries.recordedBy))
      .leftJoin(fundingMilestones, eq(fundingMilestones.id, ledgerEntries.milestoneId))
      .where(
        and(eq(ledgerEntries.tripId, tripId), eq(ledgerEntries.kind, "spend"), onlyId ? eq(ledgerEntries.id, onlyId) : undefined),
      )
      .orderBy(desc(ledgerEntries.createdAt));

    return rows.map((r) => ({
      id: r.id,
      amount: -r.amount,
      description: r.description!,
      milestone: r.milestoneId ? { id: r.milestoneId, label: r.milestoneLabel! } : null,
      recordedBy: { id: r.recordedById, name: r.recordedByName },
      recordedAt: r.recordedAt.toISOString(),
    }));
  }
}

const invalid = (issues: Record<string, string[]>) =>
  new BadRequestException({ error: "validation", message: "Some fields are invalid", issues } satisfies ApiError);
