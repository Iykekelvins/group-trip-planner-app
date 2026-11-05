import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { ItineraryItem, TripDetail } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { createGroup } from "../test/groups.js";
import { newTrip } from "../test/trips.js";
import { startTestApp } from "../test/start-test-app.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

// A trip 2-6 April, organised by Ada, with Bola going and Chidi staying home.
async function plannedTrip() {
  const { group, admin: ada, members: [bola, chidi] } = await createGroup({ baseUrl, db }, "Bola", "Chidi");
  const { body: trip } = await ada.post<TripDetail>(`/groups/${group.id}/trips`, {
    title: "Easter",
    destination: "Zanzibar",
    startsOn: "2027-04-02",
    endsOn: "2027-04-06",
    participantIds: [ada.user.id, bola!.user.id],
  });
  const base = `/groups/${group.id}/trips/${trip.id}`;
  return { ada, bola: bola!, chidi: chidi!, base, itinerary: `${base}/itinerary` };
}

describe("the itinerary", () => {
  it("lists items by day, all-day first, then by time", async () => {
    const { ada, bola, itinerary } = await plannedTrip();
    await ada.post(itinerary, { day: "2027-04-03", time: "18:00", title: "Sunset dhow cruise" });
    await ada.post(itinerary, { day: "2027-04-03", time: "09:30", title: "Spice farm tour", location: "Kizimbani" });
    await ada.post(itinerary, { day: "2027-04-02", time: "14:00", title: "Land in Zanzibar" });
    await ada.post(itinerary, { day: "2027-04-03", title: "Beach day" });

    const { body } = await bola.get<ItineraryItem[]>(itinerary);
    expect(body.map((i) => [i.day, i.time, i.title])).toEqual([
      ["2027-04-02", "14:00", "Land in Zanzibar"],
      ["2027-04-03", null, "Beach day"],
      ["2027-04-03", "09:30", "Spice farm tour"],
      ["2027-04-03", "18:00", "Sunset dhow cruise"],
    ]);
  });

  it("is seen by the whole group, and changed only by the organiser", async () => {
    const { ada, bola, chidi, itinerary } = await plannedTrip(); // Bola's going, Chidi isn't
    const { body: item } = await ada.post<ItineraryItem>(itinerary, { day: "2027-04-02", title: "Arrive" });

    for (const member of [bola, chidi]) {
      expect((await member.get<ItineraryItem[]>(itinerary)).body).toHaveLength(1);
      for (const res of [
        await member.post(itinerary, { day: "2027-04-02", title: "My idea" }),
        await member.patch(`${itinerary}/${item.id}`, { title: "Changed" }),
        await member.del(`${itinerary}/${item.id}`),
      ]) {
        expect(res.status).toBe(403);
        expect(res.body).toEqual({ error: "forbidden", message: "Only the trip's organiser can change the plan" });
      }
    }
  });

  it("only takes days within the trip", async () => {
    const { ada, itinerary } = await plannedTrip();
    const res = await ada.post(itinerary, { day: "2027-04-07", title: "Day after" });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ issues: { day: ["Pick a day during the trip (2027-04-02 to 2027-04-06)"] } });
  });

  it("validates times", async () => {
    const { ada, itinerary } = await plannedTrip();
    for (const time of ["25:00", "9:30", "noon"]) {
      expect((await ada.post(itinerary, { day: "2027-04-02", time, title: "x" })).status).toBe(400);
    }
  });

  it("can be updated (including clearing a field) and deleted", async () => {
    const { ada, itinerary } = await plannedTrip();
    const { body: item } = await ada.post<ItineraryItem>(itinerary, {
      day: "2027-04-03",
      time: "09:30",
      title: "Spice tour",
      location: "Kizimbani",
    });

    const updated = await ada.patch<ItineraryItem>(`${itinerary}/${item.id}`, { time: null, notes: "Bring cash" });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ time: null, location: "Kizimbani", notes: "Bring cash" });

    expect((await ada.patch(`${itinerary}/${item.id}`, { day: "2027-05-01" })).status).toBe(400);
    expect((await ada.patch(`${itinerary}/${item.id}`, {})).status).toBe(400);

    expect((await ada.del(`${itinerary}/${item.id}`)).status).toBe(204);
    expect((await ada.get<ItineraryItem[]>(itinerary)).body).toEqual([]);
  });

  it("can't touch another trip's items through this trip's URL", async () => {
    // Independent setups, so build them side by side.
    const [mine, theirs] = await Promise.all([plannedTrip(), plannedTrip()]);
    const { body: theirItem } = await theirs.ada.post<ItineraryItem>(theirs.itinerary, { day: "2027-04-02", title: "Theirs" });

    expect((await mine.ada.patch(`${mine.itinerary}/${theirItem.id}`, { title: "Hijacked" })).status).toBe(404);
    expect((await mine.ada.del(`${mine.itinerary}/${theirItem.id}`)).status).toBe(404);
    expect((await mine.ada.del(`${mine.itinerary}/${randomUUID()}`)).status).toBe(404);
  });

  it("needs the trip's dates, and freezes when the trip is cancelled", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const undated = await newTrip(admin, group.id, { startsOn: undefined, endsOn: undefined });
    const res = await admin.post(`${undated.base}/itinerary`, { day: "2027-04-02", title: "x" });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "no_dates" });

    const { ada, base, itinerary } = await plannedTrip();
    await ada.post(`${base}/status`, { to: "cancelled" });
    expect((await ada.post(itinerary, { day: "2027-04-02", title: "x" })).status).toBe(409);
  });
});
