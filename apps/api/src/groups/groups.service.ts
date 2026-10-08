import { Inject, Injectable } from "@nestjs/common";
import type { GroupDetail, GroupSummary } from "@trip/shared";
import { asc, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { groupMembers, groups, users } from "../db/schema.js";
import type { Membership } from "./group-member.guard.js";

const memberCount = sql<number>`(select count(*) from ${groupMembers} where ${groupMembers.groupId} = ${groups.id})::int`;

@Injectable()
export class GroupsService {
  constructor(@Inject(DB) private readonly db: Db) {}

  // The creator becomes the group's first admin, in the same transaction:
  // a group can never exist without someone able to manage it.
  async create(userId: string, name: string): Promise<GroupSummary> {
    return this.db.transaction(async (tx) => {
      const [group] = await tx.insert(groups).values({ name, createdBy: userId }).returning();
      await tx.insert(groupMembers).values({ groupId: group!.id, userId, role: "admin" });
      return { id: group!.id, name: group!.name, myRole: "admin", memberCount: 1 };
    });
  }

  // Only groups the user belongs to: the query starts from their memberships.
  listForUser(userId: string): Promise<GroupSummary[]> {
    return this.db
      .select({ id: groups.id, name: groups.name, myRole: groupMembers.role, memberCount })
      .from(groupMembers)
      .innerJoin(groups, eq(groups.id, groupMembers.groupId))
      .where(eq(groupMembers.userId, userId))
      .orderBy(desc(groupMembers.joinedAt));
  }

  // Membership is already checked by GroupMemberGuard before this runs.
  async getDetail({ groupId, role }: Membership): Promise<GroupDetail> {
    const [group] = await this.db
      .select({ id: groups.id, name: groups.name, createdAt: groups.createdAt })
      .from(groups)
      .where(eq(groups.id, groupId));
    const members = await this.db
      .select({ id: users.id, name: users.name, role: groupMembers.role, joinedAt: groupMembers.joinedAt })
      .from(groupMembers)
      .innerJoin(users, eq(users.id, groupMembers.userId))
      .where(eq(groupMembers.groupId, groupId))
      .orderBy(asc(groupMembers.joinedAt));

    return {
      id: group!.id,
      name: group!.name,
      createdAt: group!.createdAt.toISOString(),
      myRole: role,
      memberCount: members.length,
      members: members.map((m) => ({ ...m, joinedAt: m.joinedAt.toISOString() })),
    };
  }
}
