import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import type { ApiError, RecordRefund, Refund, TripStatus } from "@trip/shared";
import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { ledgerEntries, trips, users } from "../db/schema.js";
import { nairaText } from "../money/naira-text.js";
import { TripsService } from "../trips/trips.service.js";

// While the trip can hold money: during funding and the trip, and after it (leftovers go back).
const REFUNDABLE: readonly TripStatus[] = ["funding", "funded", "ongoing", "completed"];

const invalid = (issues: Record<string, string[]>) =>
  new BadRequestException({ error: "validation", message: "Some fields are invalid", issues } satisfies ApiError);

@Injectable()
export class RefundsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly trips: TripsService,
  ) {}

  // The group owner pays someone back by bank transfer (outside the app), then records it here so
  // the ledger matches. Like a spend: permanent, visible to the whole group, and never more than
  // the trip holds. Also never more than that person has put in: a refund returns their money.
  async record(groupId: string, tripId: string, userId: string, input: RecordRefund): Promise<Refund> {
    await this.trips.findInGroup(groupId, tripId, userId);

    const id = await this.db.transaction(async (tx) => {
      // The trip lock incoming payments and spends take: the balances checked below are the real
      // ones when the refund is written.
      const [trip] = await tx.select({ status: trips.status }).from(trips).where(eq(trips.id, tripId)).for("no key update");
      if (!trip || !REFUNDABLE.includes(trip.status)) {
        throw new ConflictException({ error: "not_holding_money", message: "This trip isn't holding money to refund" } satisfies ApiError);
      }

      const sum = async (forUser?: string) => {
        const [row] = (await tx
          .select({ total: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)` })
          .from(ledgerEntries)
          .where(and(eq(ledgerEntries.tripId, tripId), forUser ? eq(ledgerEntries.userId, forUser) : undefined))) as [{ total: string }];
        return Number(row.total);
      };
      const [held, theirs] = [await sum(), await sum(input.userId)];
      if (theirs <= 0) throw invalid({ userId: ["They haven't paid anything into this trip"] });
      if (input.amount > theirs) throw invalid({ amount: [`They've put in ${nairaText(theirs)}`] });
      if (input.amount > held) throw invalid({ amount: [`The trip holds ${nairaText(held)}`] });

      const [entry] = await tx
        .insert(ledgerEntries)
        .values({ tripId, userId: input.userId, kind: "refund", amount: -input.amount, description: input.note ?? null, recordedBy: userId })
        .returning({ id: ledgerEntries.id });
      return entry!.id;
    });

    const [refund] = await this.list(groupId, tripId, userId, id);
    return refund!;
  }

  // Any member can see who was paid back: the same transparency as spends.
  async list(groupId: string, tripId: string, userId: string, onlyId?: string): Promise<Refund[]> {
    await this.trips.findInGroup(groupId, tripId, userId);
    if (onlyId && !z.uuid().safeParse(onlyId).success) return [];
    const recorder = alias(users, "recorder");
    const rows = await this.db
      .select({
        id: ledgerEntries.id,
        amount: ledgerEntries.amount,
        note: ledgerEntries.description,
        toId: users.id,
        toName: users.name,
        recordedById: recorder.id,
        recordedByName: recorder.name,
        recordedAt: ledgerEntries.createdAt,
      })
      .from(ledgerEntries)
      .innerJoin(users, eq(users.id, ledgerEntries.userId))
      .innerJoin(recorder, eq(recorder.id, ledgerEntries.recordedBy))
      .where(and(eq(ledgerEntries.tripId, tripId), eq(ledgerEntries.kind, "refund"), onlyId ? eq(ledgerEntries.id, onlyId) : undefined))
      .orderBy(desc(ledgerEntries.createdAt));

    return rows.map((r) => ({
      id: r.id,
      amount: -r.amount,
      to: { id: r.toId, name: r.toName },
      note: r.note,
      recordedBy: { id: r.recordedById, name: r.recordedByName },
      recordedAt: r.recordedAt.toISOString(),
    }));
  }
}
