import type { GroupSummary } from "@trip/shared";
import { signAccessToken } from "../auth/tokens.js";
import type { Db } from "../db/client.js";
import { groupMembers, groups, users } from "../db/schema.js";
import { clientFor, type TestUser, uniqueEmail } from "./client.js";

// A group whose admin is "Ada", with each of `memberNames` as a member, inserted straight into
// the database in one transaction. Joining through real invite links is tested in invites.test.ts;
// everywhere else, this is the fast way to get to the starting line.
export async function createGroup({ baseUrl, db }: { baseUrl: string; db: Db }, ...memberNames: string[]) {
  const wanted = ["Ada", ...memberNames].map((name) => ({ name, email: uniqueEmail() }));
  const now = Date.now();

  const { group, inserted } = await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(users)
      .values(wanted)
      .returning({ id: users.id, name: users.name, email: users.email });
    // Look people up by their unique email rather than trusting the order rows come back in.
    const byEmail = (email: string) => inserted.find((u) => u.email === email)!;

    const [group] = await tx.insert(groups).values({ name: "Crew", createdBy: byEmail(wanted[0]!.email).id }).returning();
    await tx.insert(groupMembers).values(
      wanted.map((person, i) => ({
        groupId: group!.id,
        userId: byEmail(person.email).id,
        role: i === 0 ? ("admin" as const) : ("member" as const),
        // Distinct join times, so "members in joining order" is well defined.
        joinedAt: new Date(now + i),
      })),
    );
    return { group: group!, inserted };
  });

  const clients = await Promise.all(
    wanted.map(async ({ email }) => {
      const person = inserted.find((u) => u.email === email)!;
      return clientFor(baseUrl, person, await signAccessToken(person.id));
    }),
  );
  const [admin, ...members] = clients as [TestUser, ...TestUser[]];

  const summary: GroupSummary = { id: group.id, name: group.name, myRole: "admin", memberCount: wanted.length };
  return { group: summary, admin, members };
}
