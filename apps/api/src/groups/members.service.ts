import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { ApiError } from "@trip/shared";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import type { Db, Tx } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { groupMembers, groups } from "../db/schema.js";

const memberNotFound = () =>
  new NotFoundException({ error: "not_found", message: "Member not found" } satisfies ApiError);

@Injectable()
export class MembersService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async leave(groupId: string, userId: string): Promise<void> {
    await this.changeMembership(groupId, async (tx) => {
      const members = await tx
        .select({ userId: groupMembers.userId, role: groupMembers.role })
        .from(groupMembers)
        .where(eq(groupMembers.groupId, groupId));
      const me = members.find((m) => m.userId === userId);
      if (!me) throw memberNotFound();

      // Last one out: the group goes too (members and invites cascade).
      // TODO(Phase 5): refuse while any trip in the group holds money.
      if (members.length === 1) {
        await tx.delete(groups).where(eq(groups.id, groupId));
        return;
      }

      const otherAdmins = members.filter((m) => m.role === "admin" && m.userId !== userId);
      if (me.role === "admin" && otherAdmins.length === 0) {
        throw new ConflictException({
          error: "last_admin",
          message: "Make someone else an admin before you leave",
        } satisfies ApiError);
      }

      await tx.delete(groupMembers).where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
    });
  }

  // Admins remove members, not other admins (no admin wars; an admin can always leave).
  async remove(groupId: string, targetId: string): Promise<void> {
    await this.changeMembership(groupId, async (tx) => {
      const target = await this.findMember(tx, groupId, targetId);
      if (target.role === "admin") {
        throw new ForbiddenException({ error: "forbidden", message: "Admins can't be removed" } satisfies ApiError);
      }
      await tx
        .delete(groupMembers)
        .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetId), ne(groupMembers.role, "admin")));
    });
  }

  // Idempotent: making an admin an admin again changes nothing.
  async makeAdmin(groupId: string, targetId: string): Promise<void> {
    await this.changeMembership(groupId, async (tx) => {
      await this.findMember(tx, groupId, targetId);
      await tx
        .update(groupMembers)
        .set({ role: "admin" })
        .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, targetId)));
    });
  }

  // Every membership change goes through here. Locking the group row first makes changes to one
  // group happen one at a time, so rules about the whole group ("at least one admin") can't be
  // broken by two requests that each checked before the other wrote (write skew).
  private changeMembership(groupId: string, change: (tx: Tx) => Promise<void>): Promise<void> {
    return this.db.transaction(async (tx) => {
      const [group] = await tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId)).for("update");
      // Gone already, e.g. the last member left a moment ago.
      if (!group) throw new NotFoundException({ error: "not_found", message: "Group not found" } satisfies ApiError);
      await change(tx);
    });
  }

  private async findMember(tx: Tx, groupId: string, userId: string) {
    if (!z.uuid().safeParse(userId).success) throw memberNotFound();
    const [member] = await tx
      .select({ role: groupMembers.role })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
    if (!member) throw memberNotFound();
    return member;
  }
}
