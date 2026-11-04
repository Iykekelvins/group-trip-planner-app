import type { INestApplication } from "@nestjs/common";
import { type TripDetail, type TripStatus, type TripSummary, todayIn } from "@trip/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { trips } from "../db/schema.js";
import { startTestApp } from "../test/start-test-app.js";
import { createFundingTrip } from "../test/trips.js";
import { GROUP_TIME_ZONE } from "./trips.service.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

// Days from today, where the group lives: the same "today" the API uses.
const day = (n: number) => todayIn(GROUP_TIME_ZONE, new Date(Date.now() + n * 86_400_000));

// A trip with Ada going, put straight into `status` with the given days (relative to today).
async function tripOn(status: TripStatus, startsIn: number, endsIn: number) {
  const trip = await createFundingTrip({ baseUrl, db }, { Ada: 100 });
  await db.update(trips).set({ status, startsOn: day(startsIn), endsOn: day(endsIn) }).where(eq(trips.id, trip.tripId));
  const ada = trip.people.Ada!;
  return { ...trip, ada, status: async () => (await ada.get<TripDetail>(trip.base)).body.status };
}

describe("trips following the calendar", () => {
  it("puts a funded trip on the road on its first day", async () => {
    expect(await (await tripOn("funded", 0, 4)).status()).toBe("ongoing");
    expect(await (await tripOn("funded", 1, 4)).status()).toBe("funded");
  });

  it("completes a trip once its last day has passed", async () => {
    expect(await (await tripOn("ongoing", -4, -1)).status()).toBe("completed");
    // The last day itself is still part of the trip.
    expect(await (await tripOn("ongoing", -4, 0)).status()).toBe("ongoing");
  });

  it("completes a funded trip that's already over, even if nobody looked while it was on", async () => {
    expect(await (await tripOn("funded", -6, -2)).status()).toBe("completed");
  });

  it("leaves trips that never got fully funded, or were cancelled, alone", async () => {
    expect(await (await tripOn("funding", -6, -2)).status()).toBe("funding");
    expect(await (await tripOn("cancelled", -6, -2)).status()).toBe("cancelled");
  });

  it("also happens when the group's trips are listed", async () => {
    const { ada, group } = await tripOn("funded", -1, 3);
    const { body } = await ada.get<TripSummary[]>(`/groups/${group.id}/trips`);
    expect(body.map((t) => t.status)).toEqual(["ongoing"]);
  });

  it("lets people leave the group once their trip is over, even if nobody opened it", async () => {
    const trip = await createFundingTrip({ baseUrl, db }, { Ada: 100, Bola: 100 });
    await db.update(trips).set({ status: "ongoing", startsOn: day(-6), endsOn: day(-2) }).where(eq(trips.id, trip.tripId));
    expect((await trip.people.Bola!.del(`/groups/${trip.group.id}/members/me`)).status).toBe(204);
  });

  it("is the calendar's job: the organiser can't press start or finish", async () => {
    const funded = await tripOn("funded", 5, 9);
    expect((await funded.ada.post(`${funded.base}/status`, { to: "ongoing" })).status).toBe(403);
    const ongoing = await tripOn("ongoing", -1, 3);
    expect((await ongoing.ada.post(`${ongoing.base}/status`, { to: "completed" })).status).toBe(403);
  });
});
