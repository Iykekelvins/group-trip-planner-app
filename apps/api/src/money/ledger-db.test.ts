import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { groups, ledgerEntries, payments, trips } from "../db/schema.js";
import { createGroup } from "../test/groups.js";
import { startTestApp } from "../test/start-test-app.js";

// These tests talk to the database directly, bypassing the API: they prove the money rules are
// enforced by Postgres itself, so no bug (or hasty console fix) in app code can break them.

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

// A trip in funding with one succeeded payment of ₦50,000 from Ada, recorded in the ledger.
async function tripWithPayment() {
  const { group, admin: ada } = await createGroup({ baseUrl, db });
  const [trip] = await db
    .insert(trips)
    .values({ groupId: group.id, organiserId: ada.user.id, title: "Easter", status: "funding" })
    .returning();
  const [payment] = await db
    .insert(payments)
    .values({
      tripId: trip!.id,
      userId: ada.user.id,
      amountRequested: 5_000_000,
      provider: "test",
      status: "succeeded",
      clientKey: "test",
    })
    .returning();
  const [entry] = await db
    .insert(ledgerEntries)
    .values({ tripId: trip!.id, userId: ada.user.id, kind: "contribution", amount: 5_000_000, paymentId: payment!.id })
    .returning();
  return { groupId: group.id, tripId: trip!.id, userId: ada.user.id, paymentId: payment!.id, entryId: entry!.id };
}

// The Postgres error behind a failed query (Drizzle wraps it).
async function dbError(query: Promise<unknown>): Promise<string> {
  try {
    await query;
  } catch (error) {
    const cause = (error as { cause?: { message?: string } }).cause;
    return cause?.message ?? String(error);
  }
  throw new Error("expected the database to refuse");
}

describe("the ledger (enforced by Postgres)", () => {
  it("refuses to edit an entry", async () => {
    const { entryId } = await tripWithPayment();
    const message = await dbError(db.update(ledgerEntries).set({ amount: 1 }).where(eq(ledgerEntries.id, entryId)));
    expect(message).toMatch(/append-only: UPDATE is not allowed/);
  });

  it("refuses to delete an entry", async () => {
    const { entryId } = await tripWithPayment();
    const message = await dbError(db.delete(ledgerEntries).where(eq(ledgerEntries.id, entryId)));
    expect(message).toMatch(/append-only: DELETE is not allowed/);
  });

  it("records a payment's contribution only once", async () => {
    const { tripId, userId, paymentId } = await tripWithPayment();
    const message = await dbError(
      db.insert(ledgerEntries).values({ tripId, userId, kind: "contribution", amount: 5_000_000, paymentId }),
    );
    expect(message).toMatch(/ledger_entries_one_per_payment_kind/);
  });

  it("only lets each kind move money in its own direction", async () => {
    const { tripId, userId } = await tripWithPayment();
    expect(await dbError(db.insert(ledgerEntries).values({ tripId, userId, kind: "contribution", amount: -100 }))).toMatch(
      /ledger_entries_sign/,
    );
    expect(await dbError(db.insert(ledgerEntries).values({ tripId, kind: "processing_fee", amount: 75 }))).toMatch(
      /ledger_entries_sign/,
    );
  });

  it("requires a member on contributions", async () => {
    const { tripId } = await tripWithPayment();
    expect(await dbError(db.insert(ledgerEntries).values({ tripId, kind: "contribution", amount: 100 }))).toMatch(
      /ledger_entries_member/,
    );
  });
});

describe("money blocks deletes higher up", () => {
  it("won't delete a group whose trip has payments", async () => {
    const { groupId } = await tripWithPayment();
    // Deleting the group cascades to its trips, and the money rows' RESTRICT on the trip stops the
    // lot. Payments and ledger entries both guard it; which one Postgres reports first may vary.
    expect(await dbError(db.delete(groups).where(eq(groups.id, groupId)))).toMatch(
      /violates RESTRICT setting of foreign key constraint "(payments|ledger_entries)_trip_id_trips_id_fk"/,
    );
    expect(await db.select().from(groups).where(eq(groups.id, groupId))).toHaveLength(1);
  });
});
