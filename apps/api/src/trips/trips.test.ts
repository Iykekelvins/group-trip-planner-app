import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { TripDetail, TripSummary } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { createUser } from "../test/client.js";
import { createGroup } from "../test/groups.js";
import { startTestApp } from "../test/start-test-app.js";
import { newTrip } from "../test/trips.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

describe("POST /groups/:groupId/trips", () => {
  it("lets a group organiser create a trip, and makes them its organiser", async () => {
    const { group, admin: ada } = await createGroup({ baseUrl, db });

    const res = await ada.post<TripDetail>(`/groups/${group.id}/trips`, {
      title: "  Zanzibar Easter  ",
      destination: "Zanzibar",
      participantIds: [ada.user.id],
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Zanzibar Easter",
      status: "planning",
      destination: "Zanzibar",
      startsOn: null,
      endsOn: null,
      organiser: { id: ada.user.id, name: "Ada" },
      groupId: group.id,
      isOrganiser: true,
    });
  });

  it("is for the group's organisers, not every member", async () => {
    const { group, admin: ada, members: [bola] } = await createGroup({ baseUrl, db }, "Bola");
    const res = await bola!.post(`/groups/${group.id}/trips`, { title: "Mine", destination: "Lagos", participantIds: [bola!.user.id] });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "forbidden", message: "Only the group's organisers can do that" });
    // Made an organiser, they can.
    await ada.post(`/groups/${group.id}/members/${bola!.user.id}/admin`);
    expect((await newTrip(bola!, group.id)).trip.organiser.name).toBe("Bola");
  });

  it("validates the input", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const res = await admin.post(`/groups/${group.id}/trips`, { title: "", participantIds: [] });
    expect(res.status).toBe(400);
    expect(Object.keys((res.body as { issues: object }).issues).sort()).toEqual(["destination", "participantIds", "title"]);
  });

  it("is members only", async () => {
    const { group } = await createGroup({ baseUrl, db });
    const outsider = await createUser({ baseUrl, db }, "Outsider");
    const res = await outsider.post(`/groups/${group.id}/trips`, { title: "Sneaky", destination: "x", participantIds: [outsider.user.id] });
    expect(res.status).toBe(404);
  });
});

describe("GET /groups/:groupId/trips", () => {
  it("lists the group's trips, newest first, and only that group's", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const other = await createGroup({ baseUrl, db });
    await newTrip(admin, group.id, { title: "First", startsOn: undefined, endsOn: undefined });
    await newTrip(admin, group.id, { title: "Second" });
    await newTrip(other.admin, other.group.id, { title: "Someone else's" });

    const res = await admin.get<TripSummary[]>(`/groups/${group.id}/trips`);
    expect(res.body.map((t) => t.title)).toEqual(["Second", "First"]);
    // The dates are in the list, for each card.
    expect(res.body.map((t) => t.startsOn)).toEqual(["2027-04-02", null]);
  });
});

describe("GET /groups/:groupId/trips/:tripId", () => {
  it("shows the trip to any member, flagging whether they organise it", async () => {
    const { group, admin, members: [bola] } = await createGroup({ baseUrl, db }, "Bola");
    const { trip } = await newTrip(admin, group.id, { title: "Obudu" });

    const res = await bola!.get<TripDetail>(`/groups/${group.id}/trips/${trip.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Obudu", isOrganiser: false, organiser: { name: "Ada" } });
  });

  it("can't be read through another group's URL (IDOR)", async () => {
    const a = await createGroup({ baseUrl, db });
    const b = await createGroup({ baseUrl, db });
    const { trip: tripInB } = await newTrip(b.admin, b.group.id);

    // A's admin is only in group A, so they pass the membership guard for A's URL,
    // then ask for B's trip through it.
    const res = await a.admin.get(`/groups/${a.group.id}/trips/${tripInB.id}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "not_found", message: "Trip not found" });
  });

  it("returns 404 for an unknown or malformed trip id", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    expect((await admin.get(`/groups/${group.id}/trips/${randomUUID()}`)).status).toBe(404);
    expect((await admin.get(`/groups/${group.id}/trips/not-a-uuid`)).status).toBe(404);
  });
});
