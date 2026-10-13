import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { TripDetail, TripSummary } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { createUser } from "../test/client.js";
import { createGroup } from "../test/groups.js";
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

describe("POST /groups/:groupId/trips", () => {
  it("lets any member post an idea, and makes them its organiser", async () => {
    const { group, members: [bola] } = await createGroup({ baseUrl, db }, "Bola");

    const res = await bola!.post<TripDetail>(`/groups/${group.id}/trips`, {
      title: "  Zanzibar Easter  ",
      destination: "Zanzibar",
      roughDates: "Easter weekend",
      estimatedCostPerPerson: 45_000_000, // ₦450,000 in kobo
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: "Zanzibar Easter",
      status: "idea",
      destination: "Zanzibar",
      roughDates: "Easter weekend",
      estimatedCostPerPerson: 45_000_000,
      startsOn: null,
      endsOn: null,
      organiser: { id: bola!.user.id, name: "Bola" },
      groupId: group.id,
      isOrganiser: true,
    });
  });

  it("validates the input", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const res = await admin.post(`/groups/${group.id}/trips`, { title: "", estimatedCostPerPerson: 10.5 });
    expect(res.status).toBe(400);
    expect(Object.keys((res.body as { issues: object }).issues).sort()).toEqual(["estimatedCostPerPerson", "title"]);
  });

  it("is members only", async () => {
    const { group } = await createGroup({ baseUrl, db });
    const outsider = await createUser({ baseUrl, db }, "Outsider");
    expect((await outsider.post(`/groups/${group.id}/trips`, { title: "Sneaky" })).status).toBe(404);
  });
});

describe("GET /groups/:groupId/trips", () => {
  it("lists the group's trips, newest first, and only that group's", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const other = await createGroup({ baseUrl, db });
    await admin.post(`/groups/${group.id}/trips`, { title: "First" });
    await admin.post(`/groups/${group.id}/trips`, { title: "Second", roughDates: "Sometime in December" });
    await other.admin.post(`/groups/${other.group.id}/trips`, { title: "Someone else's" });

    const res = await admin.get<TripSummary[]>(`/groups/${group.id}/trips`);
    expect(res.body.map((t) => t.title)).toEqual(["Second", "First"]);
    // An idea's rough timing is in the list, for its card.
    expect(res.body.map((t) => t.roughDates)).toEqual(["Sometime in December", null]);
  });
});

describe("GET /groups/:groupId/trips/:tripId", () => {
  it("shows the trip to any member, flagging whether they organise it", async () => {
    const { group, admin, members: [bola] } = await createGroup({ baseUrl, db }, "Bola");
    const { body: trip } = await admin.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Obudu" });

    const res = await bola!.get<TripDetail>(`/groups/${group.id}/trips/${trip.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Obudu", isOrganiser: false, organiser: { name: "Ada" } });
  });

  it("can't be read through another group's URL (IDOR)", async () => {
    const a = await createGroup({ baseUrl, db });
    const b = await createGroup({ baseUrl, db });
    const { body: tripInB } = await b.admin.post<TripDetail>(`/groups/${b.group.id}/trips`, { title: "B's trip" });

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
