import type { INestApplication } from "@nestjs/common";
import type { ApiError, TripDetail } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { createUser, type TestUser } from "../test/client.js";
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

// A trip idea organised by Ada, in a group with the given members.
async function tripIdea(...memberNames: string[]) {
  const { group, admin, members } = await createGroup({ baseUrl, db }, ...memberNames);
  const { body: trip } = await admin.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Easter trip" });
  return { group, organiser: admin, members, base: `/groups/${group.id}/trips/${trip.id}` };
}

const confirmBody = (participants: TestUser[], overrides: object = {}) => ({
  destination: "Zanzibar",
  startsOn: "2027-04-02",
  endsOn: "2027-04-06",
  participantIds: participants.map((p) => p.user.id),
  ...overrides,
});

const confirm = (user: TestUser, base: string, body: object) => user.post<TripDetail>(`${base}/confirm`, body);

describe("confirming a trip", () => {
  it("locks in destination, dates and who's going", async () => {
    const { organiser, members: [bola, chidi], base } = await tripIdea("Bola", "Chidi");

    const res = await confirm(organiser, base, confirmBody([organiser, bola!]));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: "confirmed",
      destination: "Zanzibar",
      startsOn: "2027-04-02",
      endsOn: "2027-04-06",
      participants: [
        { id: organiser.user.id, name: "Ada" },
        { id: bola!.user.id, name: "Bola" },
      ],
    });
    // Not everyone in the group has to go.
    expect(res.body.participants.map((p) => p.name)).not.toContain(chidi!.user.name);
  });

  it("works straight from an idea, skipping voting", async () => {
    const { organiser, base } = await tripIdea();
    expect((await confirm(organiser, base, confirmBody([organiser]))).status).toBe(200);
  });

  it("doesn't require the organiser to be going", async () => {
    const { organiser, members: [bola], base } = await tripIdea("Bola");
    const res = await confirm(organiser, base, confirmBody([bola!]));
    expect(res.body.participants.map((p) => p.name)).toEqual(["Bola"]);
  });

  it("ignores someone listed twice", async () => {
    const { organiser, base } = await tripIdea();
    const res = await confirm(organiser, base, confirmBody([organiser, organiser]));
    expect(res.body.participants).toHaveLength(1);
  });

  it("only takes group members as participants, and saves nothing otherwise", async () => {
    const { organiser, base } = await tripIdea();
    const outsider = await createUser({ baseUrl, db }, "Outsider");

    const res = await confirm(organiser, base, confirmBody([organiser, outsider]));
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ issues: { participantIds: ["Everyone going must be a member of the group"] } });

    // All or nothing: the trip is untouched.
    const { body: trip } = await organiser.get<TripDetail>(base);
    expect(trip).toMatchObject({ status: "idea", destination: null, participants: [] });
  });

  it("validates the input", async () => {
    const { organiser, base } = await tripIdea();
    const res = await organiser.post<ApiError>(`${base}/confirm`, confirmBody([], { endsOn: "2027-04-01" }));
    expect(res.status).toBe(400);
    expect(Object.keys(res.body.issues ?? {}).sort()).toEqual(["endsOn", "participantIds"]);
  });

  it("is the organiser's call", async () => {
    const { members: [bola], base } = await tripIdea("Bola");
    expect((await confirm(bola!, base, confirmBody([bola!]))).status).toBe(403);
  });

  it("happens once: a confirmed trip can't be confirmed again", async () => {
    const { organiser, base } = await tripIdea();
    await confirm(organiser, base, confirmBody([organiser]));
    const again = await confirm(organiser, base, confirmBody([organiser], { destination: "Cape Town" }));
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({ error: "invalid_transition" });
  });

  it("must go through the confirm action, not the plain status change", async () => {
    const { organiser, base } = await tripIdea();
    const res = await organiser.post(`${base}/status`, { to: "confirmed" });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "use_confirm" });
  });

  it("closes options and voting", async () => {
    const { organiser, base } = await tripIdea();
    await confirm(organiser, base, confirmBody([organiser]));
    const res = await organiser.post(`${base}/options`, { kind: "destination", label: "Too late" });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "trip_not_open" });
  });
});

describe("cancelling a trip", () => {
  it("lets the organiser cancel before the trip starts", async () => {
    const idea = await tripIdea();
    expect((await idea.organiser.post<TripDetail>(`${idea.base}/status`, { to: "cancelled" })).body.status).toBe("cancelled");

    const confirmed = await tripIdea();
    await confirm(confirmed.organiser, confirmed.base, confirmBody([confirmed.organiser]));
    const res = await confirmed.organiser.post<TripDetail>(`${confirmed.base}/status`, { to: "cancelled" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("cancelled");
  });

  it("is the organiser's call", async () => {
    const { members: [bola], base } = await tripIdea("Bola");
    expect((await bola!.post(`${base}/status`, { to: "cancelled" })).status).toBe(403);
  });

  it("is final", async () => {
    const { organiser, base } = await tripIdea();
    await organiser.post(`${base}/status`, { to: "cancelled" });
    for (const to of ["idea", "voting", "cancelled"]) {
      expect((await organiser.post(`${base}/status`, { to })).status).toBe(409);
    }
    expect((await confirm(organiser, base, confirmBody([organiser]))).status).toBe(409);
  });
});
