import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { ApiError, Budget, BudgetItem, TripDetail } from "@trip/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { trips } from "../db/schema.js";
import { createUser } from "../test/client.js";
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

// A trip organised by Ada, with Ada and Bola going (Chidi is in the group, staying home).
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
  return { tripId: trip.id, ada, bola: bola!, chidi: chidi!, base, budget: `${base}/budget` };
}

const setStatus = (tripId: string, status: "funding") => db.update(trips).set({ status }).where(eq(trips.id, tripId));

describe("the budget", () => {
  it("adds up its items into the funding target", async () => {
    const { ada, budget } = await plannedTrip();
    await ada.post(budget, { category: "accommodation", label: "Beach villa, 4 nights", amount: 60_000_000 });
    await ada.post(budget, { category: "transport", label: "Flights", amount: 85_000_000 });

    const { body } = await ada.get<Budget>(budget);
    expect(body.items.map((i) => [i.category, i.amount])).toEqual([
      ["accommodation", 60_000_000],
      ["transport", 85_000_000],
    ]);
    expect(body.total).toBe(145_000_000); // ₦1,450,000
  });

  it("is zero with no items", async () => {
    const { ada, budget } = await plannedTrip();
    expect((await ada.get<Budget>(budget)).body).toEqual({ items: [], going: 2, total: 0 });
  });

  it("counts each-person costs once for everyone going, and follows who's going", async () => {
    const { ada, bola, chidi, base, budget } = await plannedTrip(); // Ada and Bola going
    await ada.post(budget, { category: "transport", label: "Flights", amount: 18_000_000, per: "person" });
    await ada.post(budget, { category: "accommodation", label: "Villa", amount: 60_000_000 }); // whole group, by default

    const { body } = await ada.get<Budget>(budget);
    expect(body.items.map((i) => [i.label, i.per])).toEqual([
      ["Flights", "person"],
      ["Villa", "group"],
    ]);
    expect(body).toMatchObject({ going: 2, total: 60_000_000 + 2 * 18_000_000 });

    // Chidi joins: one more set of flights; the villa costs the same.
    await ada.put(`${base}/participants`, { participantIds: [ada.user.id, bola.user.id, chidi.user.id] });
    expect((await ada.get<Budget>(budget)).body).toMatchObject({ going: 3, total: 60_000_000 + 3 * 18_000_000 });
  });

  it("takes only 'person' or 'group'", async () => {
    const { ada, budget } = await plannedTrip();
    expect((await ada.post(budget, { category: "food", label: "x", amount: 100, per: "couple" })).status).toBe(400);
  });

  it("can be seen by every member, but only the organiser edits it", async () => {
    const { ada, bola, chidi, budget } = await plannedTrip();
    await ada.post(budget, { category: "food", label: "Groceries", amount: 5_000_000 });

    expect((await chidi.get<Budget>(budget)).body.total).toBe(5_000_000);
    const res = await bola.post(budget, { category: "food", label: "Snacks", amount: 100 });
    expect(res.status).toBe(403);
  });

  it("only takes whole, positive kobo amounts and known categories", async () => {
    const { ada, budget } = await plannedTrip();
    for (const amount of [0, -100, 10.5, "5000"]) {
      expect((await ada.post(budget, { category: "food", label: "x", amount })).status).toBe(400);
    }
    expect((await ada.post(budget, { category: "souvenirs", label: "x", amount: 100 })).status).toBe(400);
  });

  it("can be updated and deleted, but not another trip's items", async () => {
    const [mine, theirs] = await Promise.all([plannedTrip(), plannedTrip()]);
    const { body: item } = await mine.ada.post<BudgetItem>(mine.budget, { category: "food", label: "Food", amount: 100 });
    const { body: theirItem } = await theirs.ada.post<BudgetItem>(theirs.budget, { category: "food", label: "x", amount: 1 });

    expect((await mine.ada.patch<BudgetItem>(`${mine.budget}/${item.id}`, { amount: 250 })).body.amount).toBe(250);
    expect((await mine.ada.patch(`${mine.budget}/${theirItem.id}`, { amount: 1 })).status).toBe(404);
    expect((await mine.ada.del(`${mine.budget}/${theirItem.id}`)).status).toBe(404);
    expect((await mine.ada.del(`${mine.budget}/${randomUUID()}`)).status).toBe(404);

    expect((await mine.ada.del(`${mine.budget}/${item.id}`)).status).toBe(204);
    expect((await mine.ada.get<Budget>(mine.budget)).body.total).toBe(0);
  });

  it("can be drafted before the dates are fixed", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { base } = await newTrip(admin, group.id, { startsOn: undefined, endsOn: undefined });
    const res = await admin.post(`${base}/budget`, { category: "other", label: "x", amount: 1 });
    expect(res.status).toBe(201);
  });

  it("locks once funding starts", async () => {
    const { ada, tripId, budget } = await plannedTrip();
    const { body: item } = await ada.post<BudgetItem>(budget, { category: "food", label: "Food", amount: 100 });
    await setStatus(tripId, "funding");

    for (const res of [
      await ada.post<ApiError>(budget, { category: "food", label: "More", amount: 1 }),
      await ada.patch<ApiError>(`${budget}/${item.id}`, { amount: 1 }),
      await ada.del<ApiError>(`${budget}/${item.id}`),
    ]) {
      expect(res.status).toBe(409);
      expect(res.body).toEqual({ error: "plan_locked", message: "This can't be changed while the trip is funding" });
    }
  });
});

describe("changing who's going", () => {
  it("replaces the list while the trip is being planned", async () => {
    const { ada, chidi, base } = await plannedTrip();
    const res = await ada.put<TripDetail>(`${base}/participants`, { participantIds: [ada.user.id, chidi.user.id] });
    expect(res.status).toBe(200);
    expect(res.body.participants.map((p) => p.name)).toEqual(["Ada", "Chidi"]);
  });

  it("only takes group members, and changes nothing otherwise", async () => {
    const { ada, base } = await plannedTrip();
    const outsider = await createUser({ baseUrl, db }, "Outsider");
    const res = await ada.put(`${base}/participants`, { participantIds: [ada.user.id, outsider.user.id] });
    expect(res.status).toBe(400);
    expect((await ada.get<TripDetail>(base)).body.participants.map((p) => p.name)).toEqual(["Ada", "Bola"]);
  });

  it("is the organiser's call", async () => {
    const { bola, base } = await plannedTrip();
    expect((await bola.put(`${base}/participants`, { participantIds: [bola.user.id] })).status).toBe(403);
  });

  it("stops once funding starts", async () => {
    const { ada, tripId, base } = await plannedTrip();
    await setStatus(tripId, "funding");
    expect((await ada.put(`${base}/participants`, { participantIds: [ada.user.id] })).status).toBe(409);
  });
});
