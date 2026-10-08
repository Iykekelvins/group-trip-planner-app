import type { INestApplication } from "@nestjs/common";
import type { TripDetail, TripOption } from "@trip/shared";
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

// A group (Ada admin + members) with a trip idea organised by Ada.
async function tripIdea(...memberNames: string[]) {
  const { group, admin, members } = await createGroup({ baseUrl, db }, ...memberNames);
  const { body: trip } = await admin.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Easter trip" });
  const base = `/groups/${group.id}/trips/${trip.id}`;
  return { group, organiser: admin, members, trip, base };
}

const addDestination = (user: TestUser, base: string, label: string) =>
  user.post<TripOption>(`${base}/options`, { kind: "destination", label });

const openVoting = (user: TestUser, base: string) => user.post<TripDetail>(`${base}/status`, { to: "voting" });

// A trip in voting with two destination options.
async function tripInVoting(...memberNames: string[]) {
  const setup = await tripIdea(...memberNames);
  const { body: zanzibar } = await addDestination(setup.organiser, setup.base, "Zanzibar");
  const { body: capeTown } = await addDestination(setup.organiser, setup.base, "Cape Town");
  await openVoting(setup.organiser, setup.base);
  return { ...setup, zanzibar, capeTown };
}

describe("adding options", () => {
  it("lets any member suggest destinations and date ranges", async () => {
    const { members: [bola], base } = await tripIdea("Bola");

    const destination = await addDestination(bola!, base, "  Zanzibar ");
    expect(destination.status).toBe(201);
    expect(destination.body).toMatchObject({ kind: "destination", label: "Zanzibar", startsOn: null, voteCount: 0 });

    const dates = await bola!.post<TripOption>(`${base}/options`, {
      kind: "dates",
      startsOn: "2027-04-02",
      endsOn: "2027-04-06",
    });
    expect(dates.status).toBe(201);
    expect(dates.body).toMatchObject({ kind: "dates", label: null, startsOn: "2027-04-02", endsOn: "2027-04-06" });
  });

  it("rejects malformed options", async () => {
    const { organiser, base } = await tripIdea();
    const backwards = await organiser.post(`${base}/options`, { kind: "dates", startsOn: "2027-04-06", endsOn: "2027-04-02" });
    expect(backwards.status).toBe(400);
    expect(backwards.body).toMatchObject({ issues: { endsOn: ["The trip can't end before it starts"] } });

    expect((await organiser.post(`${base}/options`, { kind: "destination" })).status).toBe(400);
    expect((await organiser.post(`${base}/options`, { kind: "dates", startsOn: "next week", endsOn: "2027-04-02" })).status).toBe(400);
    expect((await organiser.post(`${base}/options`, { kind: "vibes", label: "beach" })).status).toBe(400);
  });

  it("is members only", async () => {
    const { base } = await tripIdea();
    const outsider = await createUser({ baseUrl, db }, "Outsider");
    expect((await addDestination(outsider, base, "Sneaky")).status).toBe(404);
  });
});

describe("opening voting", () => {
  it("needs at least two options of one kind", async () => {
    const { organiser, base } = await tripIdea();
    await addDestination(organiser, base, "Zanzibar");

    const res = await openVoting(organiser, base);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "not_enough_options" });

    await addDestination(organiser, base, "Cape Town");
    const opened = await openVoting(organiser, base);
    expect(opened.status).toBe(200);
    expect(opened.body.status).toBe("voting");
  });

  it("is the organiser's call, not a member's", async () => {
    const { members: [bola], base, organiser } = await tripIdea("Bola");
    await addDestination(organiser, base, "Zanzibar");
    await addDestination(organiser, base, "Cape Town");

    const res = await openVoting(bola!, base);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "forbidden", message: "Only the trip's organiser can do that" });
  });

  it("refuses steps the lifecycle doesn't have", async () => {
    const { organiser, base } = await tripInVoting();
    const again = await openVoting(organiser, base);
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: "invalid_transition", message: "A trip can't go from voting to voting" });

    const skipAhead = await organiser.post(`${base}/status`, { to: "funded" });
    expect(skipAhead.status).toBe(409);
  });

  it("lets exactly one of two simultaneous requests win", async () => {
    const { organiser, base } = await tripIdea();
    await addDestination(organiser, base, "Zanzibar");
    await addDestination(organiser, base, "Cape Town");

    const results = await Promise.all([openVoting(organiser, base), openVoting(organiser, base)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});

describe("voting", () => {
  it("is approval voting: vote for every option you'd be happy with", async () => {
    const { members: [bola, chidi], base, zanzibar, capeTown } = await tripInVoting("Bola", "Chidi");

    expect((await bola!.put(`${base}/options/${zanzibar.id}/vote`)).status).toBe(204);
    await bola!.put(`${base}/options/${capeTown.id}/vote`);
    await chidi!.put(`${base}/options/${zanzibar.id}/vote`);

    const { body: options } = await bola!.get<TripOption[]>(`${base}/options`);
    expect(options.map((o) => [o.label, o.voteCount, o.votedByMe, o.voters.map((v) => v.name)])).toEqual([
      ["Zanzibar", 2, true, ["Bola", "Chidi"]],
      ["Cape Town", 1, true, ["Bola"]],
    ]);
  });

  it("is harmless to repeat, and can be taken back", async () => {
    const { members: [bola], base, zanzibar } = await tripInVoting("Bola");
    await bola!.put(`${base}/options/${zanzibar.id}/vote`);
    await bola!.put(`${base}/options/${zanzibar.id}/vote`);
    expect((await bola!.get<TripOption[]>(`${base}/options`)).body[0]?.voteCount).toBe(1);

    expect((await bola!.del(`${base}/options/${zanzibar.id}/vote`)).status).toBe(204);
    expect((await bola!.del(`${base}/options/${zanzibar.id}/vote`)).status).toBe(204);
    expect((await bola!.get<TripOption[]>(`${base}/options`)).body[0]?.voteCount).toBe(0);
  });

  it("only works while voting is open", async () => {
    const { organiser, base } = await tripIdea();
    const { body: option } = await addDestination(organiser, base, "Zanzibar");
    const res = await organiser.put(`${base}/options/${option.id}/vote`);
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: "voting_closed" });
  });

  it("can't vote on another trip's option through this trip's URL", async () => {
    const mine = await tripInVoting();
    const theirs = await tripInVoting();
    const res = await mine.organiser.put(`${mine.base}/options/${theirs.zanzibar.id}/vote`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "not_found", message: "Option not found" });
  });
});
