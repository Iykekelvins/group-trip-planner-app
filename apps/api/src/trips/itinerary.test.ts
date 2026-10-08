import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { ItineraryItem, TripDetail } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createGroup } from "../test/groups.js";
import { type CapturingMailer, startTestApp } from "../test/start-test-app.js";

let app: INestApplication;
let baseUrl: string;
let mailer: CapturingMailer;

beforeAll(async () => {
  ({ app, baseUrl, mailer } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

// A trip 2-6 April, organised by Ada, with Bola going and Chidi staying home.
async function confirmedTrip() {
  const { group, admin: ada, members: [bola, chidi] } = await createGroup(baseUrl, mailer, "Bola", "Chidi");
  const { body: trip } = await ada.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Easter" });
  const base = `/groups/${group.id}/trips/${trip.id}`;
  await ada.post(`${base}/confirm`, {
    destination: "Zanzibar",
    startsOn: "2027-04-02",
    endsOn: "2027-04-06",
    participantIds: [ada.user.id, bola!.user.id],
  });
  return { ada, bola: bola!, chidi: chidi!, base, itinerary: `${base}/itinerary` };
}

describe("the itinerary", () => {
  it("lists items by day, all-day first, then by time", async () => {
    const { bola, itinerary } = await confirmedTrip();
    await bola.post(itinerary, { day: "2027-04-03", time: "18:00", title: "Sunset dhow cruise" });
    await bola.post(itinerary, { day: "2027-04-03", time: "09:30", title: "Spice farm tour", location: "Kizimbani" });
    await bola.post(itinerary, { day: "2027-04-02", time: "14:00", title: "Land in Zanzibar" });
    await bola.post(itinerary, { day: "2027-04-03", title: "Beach day" });

    const { body } = await bola.get<ItineraryItem[]>(itinerary);
    expect(body.map((i) => [i.day, i.time, i.title])).toEqual([
      ["2027-04-02", "14:00", "Land in Zanzibar"],
      ["2027-04-03", null, "Beach day"],
      ["2027-04-03", "09:30", "Spice farm tour"],
      ["2027-04-03", "18:00", "Sunset dhow cruise"],
    ]);
  });

  it("can be seen by members who aren't going, but not edited by them", async () => {
    const { ada, chidi, itinerary } = await confirmedTrip();
    await ada.post(itinerary, { day: "2027-04-02", title: "Arrive" });

    expect((await chidi.get<ItineraryItem[]>(itinerary)).body).toHaveLength(1);
    const res = await chidi.post(itinerary, { day: "2027-04-02", title: "Gatecrash" });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "forbidden", message: "Only people going on the trip can edit the itinerary" });
  });

  it("only takes days within the trip", async () => {
    const { ada, itinerary } = await confirmedTrip();
    const res = await ada.post(itinerary, { day: "2027-04-07", title: "Day after" });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ issues: { day: ["Pick a day during the trip (2027-04-02 to 2027-04-06)"] } });
  });

  it("validates times", async () => {
    const { ada, itinerary } = await confirmedTrip();
    for (const time of ["25:00", "9:30", "noon"]) {
      expect((await ada.post(itinerary, { day: "2027-04-02", time, title: "x" })).status).toBe(400);
    }
  });

  it("can be updated (including clearing a field) and deleted", async () => {
    const { bola, itinerary } = await confirmedTrip();
    const { body: item } = await bola.post<ItineraryItem>(itinerary, {
      day: "2027-04-03",
      time: "09:30",
      title: "Spice tour",
      location: "Kizimbani",
    });

    const updated = await bola.patch<ItineraryItem>(`${itinerary}/${item.id}`, { time: null, notes: "Bring cash" });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ time: null, location: "Kizimbani", notes: "Bring cash" });

    expect((await bola.patch(`${itinerary}/${item.id}`, { day: "2027-05-01" })).status).toBe(400);
    expect((await bola.patch(`${itinerary}/${item.id}`, {})).status).toBe(400);

    expect((await bola.del(`${itinerary}/${item.id}`)).status).toBe(204);
    expect((await bola.get<ItineraryItem[]>(itinerary)).body).toEqual([]);
  });

  it("can't touch another trip's items through this trip's URL", async () => {
    // Built side by side: each setup is ~13 requests to Frankfurt, too slow to do one after the other.
    const [mine, theirs] = await Promise.all([confirmedTrip(), confirmedTrip()]);
    const { body: theirItem } = await theirs.ada.post<ItineraryItem>(theirs.itinerary, { day: "2027-04-02", title: "Theirs" });

    expect((await mine.ada.patch(`${mine.itinerary}/${theirItem.id}`, { title: "Hijacked" })).status).toBe(404);
    expect((await mine.ada.del(`${mine.itinerary}/${theirItem.id}`)).status).toBe(404);
    expect((await mine.ada.del(`${mine.itinerary}/${randomUUID()}`)).status).toBe(404);
  });

  it("opens at confirmation and freezes when the trip is cancelled", async () => {
    const { group, admin } = await createGroup(baseUrl, mailer);
    const { body: idea } = await admin.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Someday" });
    const res = await admin.post(`/groups/${group.id}/trips/${idea.id}/itinerary`, { day: "2027-04-02", title: "x" });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "itinerary_closed" });

    const { ada, base, itinerary } = await confirmedTrip();
    await ada.post(`${base}/status`, { to: "cancelled" });
    expect((await ada.post(itinerary, { day: "2027-04-02", title: "x" })).status).toBe(409);
  });
});
