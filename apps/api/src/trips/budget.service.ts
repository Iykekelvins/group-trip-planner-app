import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import {
  type ApiError,
  type Budget,
  type BudgetItem,
  budgetSums,
  budgetTotal,
  type CreateBudgetItem,
  type TripStatus,
  type UpdateBudgetItem,
} from "@trip/shared";
import { and, asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { tripBudgetItems, tripParticipants } from "../db/schema.js";
import { TripsService } from "./trips.service.js";

// The budget can change while the trip is being planned; it locks when funding starts.
const PLANNING: readonly TripStatus[] = ["planning"];

const itemNotFound = () =>
  new NotFoundException({ error: "not_found", message: "Budget item not found" } satisfies ApiError);

const toItem = (row: typeof tripBudgetItems.$inferSelect): BudgetItem => ({
  id: row.id,
  category: row.category,
  label: row.label,
  amount: row.amount,
  per: row.per,
});

@Injectable()
export class BudgetService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly trips: TripsService,
  ) {}

  // Any member can see the budget.
  async get(groupId: string, tripId: string, userId: string): Promise<Budget> {
    await this.trips.findInGroup(groupId, tripId, userId);
    const rows = await this.db
      .select()
      .from(tripBudgetItems)
      .where(eq(tripBudgetItems.tripId, tripId))
      .orderBy(asc(tripBudgetItems.createdAt));
    const items = rows.map(toItem);
    const [{ going }] = (await this.db
      .select({ going: count() })
      .from(tripParticipants)
      .where(eq(tripParticipants.tripId, tripId))) as [{ going: number }];
    return { items, going, total: budgetTotal(budgetSums(items), going) };
  }

  add(groupId: string, tripId: string, userId: string, input: CreateBudgetItem): Promise<BudgetItem> {
    return this.trips.planningChange(groupId, tripId, userId, PLANNING, async (tx) => {
      const [row] = await tx
        .insert(tripBudgetItems)
        .values({ tripId, createdBy: userId, ...input })
        .returning();
      return toItem(row!);
    });
  }

  update(groupId: string, tripId: string, itemId: string, userId: string, input: UpdateBudgetItem): Promise<BudgetItem> {
    return this.trips.planningChange(groupId, tripId, userId, PLANNING, async (tx) => {
      if (!z.uuid().safeParse(itemId).success) throw itemNotFound();
      const [row] = await tx
        .update(tripBudgetItems)
        .set(input)
        .where(and(eq(tripBudgetItems.id, itemId), eq(tripBudgetItems.tripId, tripId)))
        .returning();
      if (!row) throw itemNotFound();
      return toItem(row);
    });
  }

  remove(groupId: string, tripId: string, itemId: string, userId: string): Promise<void> {
    return this.trips.planningChange(groupId, tripId, userId, PLANNING, async (tx) => {
      if (!z.uuid().safeParse(itemId).success) throw itemNotFound();
      const [row] = await tx
        .delete(tripBudgetItems)
        .where(and(eq(tripBudgetItems.id, itemId), eq(tripBudgetItems.tripId, tripId)))
        .returning({ id: tripBudgetItems.id });
      if (!row) throw itemNotFound();
    });
  }
}
