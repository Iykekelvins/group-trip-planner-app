import type { INestApplication } from "@nestjs/common";
import type { ApiError, TripDetail } from "@trip/shared";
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

describe("creating a trip", () => {
  it("records where, when and who's going, as the group agreed", async () => {
    const { group, admin: ada, members: [bola, chidi] } = await createGroup({ baseUrl, db }, "Bola", "Chidi");
    const { trip } = await newTrip(ada, group.id, { participantIds: [ada.user.id, bola!.user.id] });

    expect(trip).toMatchObject({
      status: "planning",
      destination: "Zanzibar",
      startsOn: "2027-04-02",
      endsOn: "2027-04-06",
      participants: [
        { id: ada.user.id, name: "Ada" },
        { id: bola!.user.id, name: "Bola" },
      ],
    });
    // Not everyone in the group has to go.
    expect(trip.participants.map((p) => p.name)).not.toContain(chidi!.user.name);
  });

  it("can leave the dates for later", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { trip } = await newTrip(admin, group.id, { startsOn: undefined, endsOn: undefined });
    expect(trip).toMatchObject({ status: "planning", startsOn: null, endsOn: null });
  });

  it("takes both dates or neither, in order", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const post = (body: object) =>
      admin.post<ApiError>(`/groups/${group.id}/trips`, { title: "x", destination: "y", participantIds: [admin.user.id], ...body });

    expect((await post({ startsOn: "2027-04-02" })).body.issues).toEqual({ endsOn: ["When's the last day?"] });
    expect((await post({ endsOn: "2027-04-02" })).body.issues).toEqual({ startsOn: ["When's the first day?"] });
    expect((await post({ startsOn: "2027-04-02", endsOn: "2027-04-01" })).body.issues).toEqual({
      endsOn: ["The trip can't end before it starts"],
    });
  });

  it("doesn't require the organiser to be going", async () => {
    const { group, admin, members: [bola] } = await createGroup({ baseUrl, db }, "Bola");
    const { trip } = await newTrip(admin, group.id, { participantIds: [bola!.user.id] });
    expect(trip.participants.map((p) => p.name)).toEqual(["Bola"]);
  });

  it("ignores someone listed twice", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { trip } = await newTrip(admin, group.id, { participantIds: [admin.user.id, admin.user.id] });
    expect(trip.participants).toHaveLength(1);
  });

  it("only takes group members as participants, and saves nothing otherwise", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const outsider = await createUser({ baseUrl, db }, "Outsider");

    const res = await admin.post(`/groups/${group.id}/trips`, {
      title: "Easter",
      destination: "Zanzibar",
      participantIds: [admin.user.id, outsider.user.id],
    });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ issues: { participantIds: ["Everyone going must be a member of the group"] } });
    // All or nothing: no trip was created.
    expect((await admin.get<unknown[]>(`/groups/${group.id}/trips`)).body).toEqual([]);
  });
});

describe("changing the trip's details", () => {
  it("lets the organiser change the name, where and when while planning", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { base } = await newTrip(admin, group.id, { startsOn: undefined, endsOn: undefined });

    const res = await admin.put<TripDetail>(base, {
      title: "Cape Town",
      destination: "Cape Town",
      startsOn: "2027-05-01",
      endsOn: "2027-05-05",
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ title: "Cape Town", destination: "Cape Town", startsOn: "2027-05-01", endsOn: "2027-05-05" });

    // Sent whole: no dates means "not fixed yet".
    expect((await admin.put<TripDetail>(base, { title: "Cape Town", destination: "Cape Town" })).body).toMatchObject({
      startsOn: null,
      endsOn: null,
    });
  });

  it("won't leave planned days outside the trip", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { base } = await newTrip(admin, group.id);
    await admin.post(`${base}/itinerary`, { day: "2027-04-05", title: "Beach" });

    const res = await admin.put<ApiError>(base, { title: "Easter", destination: "Zanzibar", startsOn: "2027-04-02", endsOn: "2027-04-04" });
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.issues ?? {})).toEqual(["startsOn"]);
    expect((await admin.get<TripDetail>(base)).body.endsOn).toBe("2027-04-06");

    // Still fine if the day stays inside.
    const wider = { title: "Easter", destination: "Zanzibar", startsOn: "2027-04-01", endsOn: "2027-04-07" };
    expect((await admin.put(base, wider)).status).toBe(200);
  });

  it("is the organiser's call", async () => {
    const { group, admin, members: [bola] } = await createGroup({ baseUrl, db }, "Bola");
    const { base } = await newTrip(admin, group.id, { participantIds: [admin.user.id, bola!.user.id] });
    expect((await bola!.put(base, { title: "Mine now", destination: "Lagos" })).status).toBe(403);
  });

  it("stops once the trip leaves planning", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { base } = await newTrip(admin, group.id);
    await admin.post(`${base}/status`, { to: "cancelled" });
    const res = await admin.put(base, { title: "Easter", destination: "Zanzibar" });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "plan_locked" });
  });
});

describe("cancelling a trip", () => {
  it("lets the organiser cancel before the trip starts", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { base } = await newTrip(admin, group.id);
    const res = await admin.post<TripDetail>(`${base}/status`, { to: "cancelled" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("cancelled");
  });

  it("is the organiser's call", async () => {
    const { group, admin, members: [bola] } = await createGroup({ baseUrl, db }, "Bola");
    const { base } = await newTrip(admin, group.id);
    expect((await bola!.post(`${base}/status`, { to: "cancelled" })).status).toBe(403);
  });

  it("is final", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { base } = await newTrip(admin, group.id);
    await admin.post(`${base}/status`, { to: "cancelled" });
    for (const to of ["planning", "funding", "cancelled"]) {
      expect((await admin.post(`${base}/status`, { to })).status).toBe(409);
    }
  });
});
