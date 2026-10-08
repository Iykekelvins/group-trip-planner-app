import type { Db } from "../db/client.js";
import { fundingMilestones, trips, tripParticipants, tripShares } from "../db/schema.js";
import type { TestUser } from "./client.js";
import { createGroup } from "./groups.js";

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
