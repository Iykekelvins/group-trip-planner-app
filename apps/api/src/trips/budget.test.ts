import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { ApiError, Budget, BudgetItem, TripDetail } from "@trip/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { trips } from "../db/schema.js";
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

// A trip organised by Ada, confirmed with Ada and Bola going (Chidi is in the group, staying home).
async function confirmedTrip() {
  const { group, admin: ada, members: [bola, chidi] } = await createGroup({ baseUrl, db }, "Bola", "Chidi");
  const { body: trip } = await ada.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Easter" });
  const base = `/groups/${group.id}/trips/${trip.id}`;
  await ada.post(`${base}/confirm`, {
    destination: "Zanzibar",
    startsOn: "2027-04-02",
    endsOn: "2027-04-06",
    participantIds: [ada.user.id, bola!.user.id],
  });
  return { tripId: trip.id, ada, bola: bola!, chidi: chidi!, base, budget: `${base}/budget` };
}

const setStatus = (tripId: string, status: "funding") => db.update(trips).set({ status }).where(eq(trips.id, tripId));

describe("the budget", () => {
  it("adds up its items into the funding target", async () => {
    const { ada, budget } = await confirmedTrip();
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
    const { ada, budget } = await confirmedTrip();
    expect((await ada.get<Budget>(budget)).body).toEqual({ items: [], total: 0 });
  });

  it("can be seen by every member, but only the organiser edits it", async () => {
    const { ada, bola, chidi, budget } = await confirmedTrip();
    await ada.post(budget, { category: "food", label: "Groceries", amount: 5_000_000 });

    expect((await chidi.get<Budget>(budget)).body.total).toBe(5_000_000);
    const res = await bola.post(budget, { category: "food", label: "Snacks", amount: 100 });
    expect(res.status).toBe(403);
  });

  it("only takes whole, positive kobo amounts and known categories", async () => {
    const { ada, budget } = await confirmedTrip();
    for (const amount of [0, -100, 10.5, "5000"]) {
      expect((await ada.post(budget, { category: "food", label: "x", amount })).status).toBe(400);
    }
    expect((await ada.post(budget, { category: "souvenirs", label: "x", amount: 100 })).status).toBe(400);
  });

  it("can be updated and deleted, but not another trip's items", async () => {
    const [mine, theirs] = await Promise.all([confirmedTrip(), confirmedTrip()]);
    const { body: item } = await mine.ada.post<BudgetItem>(mine.budget, { category: "food", label: "Food", amount: 100 });
    const { body: theirItem } = await theirs.ada.post<BudgetItem>(theirs.budget, { category: "food", label: "x", amount: 1 });

    expect((await mine.ada.patch<BudgetItem>(`${mine.budget}/${item.id}`, { amount: 250 })).body.amount).toBe(250);
    expect((await mine.ada.patch(`${mine.budget}/${theirItem.id}`, { amount: 1 })).status).toBe(404);
    expect((await mine.ada.del(`${mine.budget}/${theirItem.id}`)).status).toBe(404);
    expect((await mine.ada.del(`${mine.budget}/${randomUUID()}`)).status).toBe(404);

    expect((await mine.ada.del(`${mine.budget}/${item.id}`)).status).toBe(204);
    expect((await mine.ada.get<Budget>(mine.budget)).body.total).toBe(0);
  });

  it("can be drafted before the trip is confirmed", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { body: idea } = await admin.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Someday" });
    const res = await admin.post(`/groups/${group.id}/trips/${idea.id}/budget`, { category: "other", label: "x", amount: 1 });
    expect(res.status).toBe(201);
  });

  it("locks once funding starts", async () => {
    const { ada, tripId, budget } = await confirmedTrip();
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
  it("replaces the list while the trip is confirmed", async () => {
    const { ada, chidi, base } = await confirmedTrip();
    const res = await ada.put<TripDetail>(`${base}/participants`, { participantIds: [ada.user.id, chidi.user.id] });
    expect(res.status).toBe(200);
    expect(res.body.participants.map((p) => p.name)).toEqual(["Ada", "Chidi"]);
  });

  it("only takes group members, and changes nothing otherwise", async () => {
    const { ada, base } = await confirmedTrip();
    const outsider = await createUser({ baseUrl, db }, "Outsider");
    const res = await ada.put(`${base}/participants`, { participantIds: [ada.user.id, outsider.user.id] });
    expect(res.status).toBe(400);
    expect((await ada.get<TripDetail>(base)).body.participants.map((p) => p.name)).toEqual(["Ada", "Bola"]);
  });

  it("is the organiser's call", async () => {
    const { bola, base } = await confirmedTrip();
    expect((await bola.put(`${base}/participants`, { participantIds: [bola.user.id] })).status).toBe(403);
  });

  it("only works between confirming and funding", async () => {
    const { group, admin } = await createGroup({ baseUrl, db });
    const { body: idea } = await admin.post<TripDetail>(`/groups/${group.id}/trips`, { title: "Someday" });
    const res = await admin.put(`/groups/${group.id}/trips/${idea.id}/participants`, { participantIds: [admin.user.id] });
    expect(res.status).toBe(409);

    const { ada, tripId, base } = await confirmedTrip();
    await setStatus(tripId, "funding");
    expect((await ada.put(`${base}/participants`, { participantIds: [ada.user.id] })).status).toBe(409);
  });
});
