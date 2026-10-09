import type { INestApplication } from "@nestjs/common";
import type { ApiError, TripDetail } from "@trip/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { groups, trips } from "../db/schema.js";
import { createGroup } from "../test/groups.js";
import { payFor } from "../test/payments.js";
import { startTestApp } from "../test/start-test-app.js";
import { createFundingTrip } from "../test/trips.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

const setStatus = (tripId: string, status: "funded" | "ongoing" | "completed" | "cancelled") =>
  db.update(trips).set({ status }).where(eq(trips.id, tripId));

describe("money ties people to their group", () => {
  it("stops someone going on a funding trip from leaving or being removed", async () => {
    const { group, people: { Ada: ada, Bola: bola } } = await createFundingTrip({ baseUrl, db }, { Ada: 100, Bola: 100 });

    const leave = await bola!.del<ApiError>(`/groups/${group.id}/members/me`);
    expect(leave.status).toBe(409);
    expect(leave.body).toEqual({
      error: "on_money_trip",
      message: "You're going on a trip that's collecting or holding money. Leaving is possible once it's completed or cancelled.",
    });

    const remove = await ada!.del<ApiError>(`/groups/${group.id}/members/${bola!.user.id}`);
    expect(remove.status).toBe(409);
    expect(remove.body.message).toMatch(/^They're going on a trip/);
  });

  it("holds through funded and ongoing, and lets go once the trip is over", async () => {
    for (const [status, expected] of [
      ["funded", 409],
      ["ongoing", 409],
      ["completed", 204],
      ["cancelled", 204],
    ] as const) {
      const { group, tripId, people: { Bola: bola } } = await createFundingTrip({ baseUrl, db }, { Ada: 100, Bola: 100 });
      await setStatus(tripId, status);
      expect((await bola!.del(`/groups/${group.id}/members/me`)).status).toBe(expected);
    }
  });

  it("stops the organiser of a trip that isn't over from leaving", async () => {
    const { group, admin: ada, members: [bola] } = await createGroup({ baseUrl, db }, "Bola");
    const { body: trip } = await bola!.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Bola's idea" });

    const res = await bola!.del(`/groups/${group.id}/members/me`);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "organises_trip" });
    expect((await ada.del(`/groups/${group.id}/members/${bola!.user.id}`)).status).toBe(409);

    // Cancelling the idea frees them.
    await bola!.post(`/groups/${group.id}/trips/${trip.id}/status`, { to: "cancelled" });
    expect((await bola!.del(`/groups/${group.id}/members/me`)).status).toBe(204);
  });
});

describe("leaving a trip that's still being planned", () => {
  it("takes you off its list of who's going", async () => {
    const { group, admin: ada, members: [bola] } = await createGroup({ baseUrl, db }, "Bola");
    const { body: trip } = await ada.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Easter" });
    const base = `/groups/${group.id}/trips/${trip.id}`;
    await ada.post(`${base}/confirm`, {
      destination: "Zanzibar",
      startsOn: "2027-04-02",
      endsOn: "2027-04-06",
      participantIds: [ada.user.id, bola!.user.id],
    });

    expect((await bola!.del(`/groups/${group.id}/members/me`)).status).toBe(204);
    expect((await ada.get<TripDetail>(base)).body.participants.map((p) => p.name)).toEqual(["Ada"]);
  });
});

describe("the last member leaving", () => {
  it("can't delete a group with payment history: it stays, with a clear reason", async () => {
    // Ada alone, with a trip that took a payment and was then cancelled.
    const { group, tripId, base, people: { Ada: ada } } = await createFundingTrip({ baseUrl, db }, { Ada: 1_000_000 });
    await payFor(baseUrl, ada!, base, 500_000);
    await setStatus(tripId, "cancelled");

    const res = await ada!.del(`/groups/${group.id}/members/me`);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "has_payment_history" });
    expect(await db.select().from(groups).where(eq(groups.id, group.id))).toHaveLength(1);
  });

  it("still deletes a group that never took money", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    expect((await admin.del(`/groups/${group.id}/members/me`)).status).toBe(204);
    expect(await db.select().from(groups).where(eq(groups.id, group.id))).toHaveLength(0);
  });
});
