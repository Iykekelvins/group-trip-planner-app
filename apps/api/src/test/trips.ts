import type { CreateTrip, TripDetail } from "@trip/shared";
import { eq } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { fundingMilestones, trips, tripParticipants, tripShares } from "../db/schema.js";
import type { TestUser } from "./client.js";
import { createGroup } from "./groups.js";

// A trip being planned, created through the API by `by`: Zanzibar, 2-6 April 2027, with only
// them going unless `overrides` says otherwise (pass startsOn/endsOn: undefined for no dates).
export async function newTrip(by: TestUser, groupId: string, overrides: Partial<CreateTrip> = {}) {
  const res = await by.post<TripDetail>(`/groups/${groupId}/trips`, {
    title: "Easter",
    destination: "Zanzibar",
    startsOn: "2027-04-02",
    endsOn: "2027-04-06",
    participantIds: [by.user.id],
    ...overrides,
  });
  if (res.status !== 201) throw new Error(`Couldn't create the trip: ${res.status} ${JSON.stringify(res.body)}`);
  return { trip: res.body, base: `/groups/${groupId}/trips/${res.body.id}` };
}

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

// A trip already in "funding", inserted straight into the database: Ada organises; each person in
// `shares` is going with that frozen share (kobo); 40% due in 30 days, the rest in 60.
// Getting here through the real API is covered by start-funding.test.ts.
export async function createFundingTrip(ctx: { baseUrl: string; db: Db }, shares: Record<string, number>) {
  const names = Object.keys(shares).filter((n) => n !== "Ada");
  const { group, admin: ada, members } = await createGroup(ctx, ...names);
  const people: Record<string, TestUser> = { Ada: ada, ...Object.fromEntries(names.map((n, i) => [n, members[i]!])) };

  const tripId = await ctx.db.transaction(async (tx) => {
    const [trip] = await tx
      .insert(trips)
      .values({
        groupId: group.id,
        organiserId: ada.user.id,
        title: "Easter",
        status: "funding",
        destination: "Zanzibar",
        startsOn: inDays(90),
        endsOn: inDays(95),
      })
      .returning({ id: trips.id });
    const going = Object.entries(shares).map(([name, amount]) => ({ tripId: trip!.id, userId: people[name]!.user.id, amount }));
    await tx.insert(tripParticipants).values(going.map(({ tripId, userId }) => ({ tripId, userId })));
    await tx.insert(tripShares).values(going);
    await tx.insert(fundingMilestones).values([
      { tripId: trip!.id, label: "Deposit", dueOn: inDays(30), cumulativeBps: 4000 },
      { tripId: trip!.id, label: "Balance", dueOn: inDays(60), cumulativeBps: 10_000 },
    ]);
    return trip!.id;
  });

  return { group, tripId, people, base: `/groups/${group.id}/trips/${tripId}` };
}

// Moves a trip's dates so it ran from 10 days ago to 2 days ago: the next read finds it over.
export const tripInThePast = (db: Db, tripId: string) =>
  db.update(trips).set({ startsOn: inDays(-10), endsOn: inDays(-2) }).where(eq(trips.id, tripId));
