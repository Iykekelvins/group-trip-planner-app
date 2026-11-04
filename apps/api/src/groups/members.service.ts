import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { ApiError, TripStatus } from "@trip/shared";
import { and, eq, inArray, ne, notInArray } from "drizzle-orm";
import { z } from "zod";
import type { Db, Tx } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { groupMembers, groups, payments, trips, tripParticipants, tripShares } from "../db/schema.js";
import { followCalendar } from "../trips/trips.service.js";

const memberNotFound = () =>
  new NotFoundException({ error: "not_found", message: "Member not found" } satisfies ApiError);

const conflict = (error: string, message: string) => new ConflictException({ error, message } satisfies ApiError);

// Trips where money is being collected, held or spent. Someone with a share in one can't leave.
const MONEY_STATUSES: TripStatus[] = ["funding", "funded", "ongoing"];
// Trips still being planned: leaving just takes you off their "who's going" list.
const PLANNING_STATUSES: TripStatus[] = ["planning"];
// Trips that are over, one way or the other.
const FINISHED_STATUSES: TripStatus[] = ["completed", "cancelled"];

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
      await this.assertFreeToGo(tx, groupId, userId, "you");

      // Last one out: the group goes too (members, invites and trips cascade), unless it has payment
      // history. Payment records are permanent (the database refuses to delete them), so a group
      // that ever took money stays.
      if (members.length === 1) {
        const [paid] = await tx
          .select({ id: payments.id })
          .from(payments)
          .innerJoin(trips, eq(trips.id, payments.tripId))
          .where(eq(trips.groupId, groupId))
          .limit(1);
        if (paid) {
          throw conflict("has_payment_history", "This group has payment history, so its last member can't leave it");
        }
        await tx.delete(groups).where(eq(groups.id, groupId));
        return;
      }

      const otherAdmins = members.filter((m) => m.role === "admin" && m.userId !== userId);
      if (me.role === "admin" && otherAdmins.length === 0) {
        throw new ConflictException({
          error: "last_admin",
          message: "Make someone else an organiser before you leave",
        } satisfies ApiError);
      }

      await this.releaseFromPlannedTrips(tx, groupId, userId);
      await tx.delete(groupMembers).where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
    });
  }

  // Admins remove members, not other admins (no admin wars; an admin can always leave).
  async remove(groupId: string, targetId: string): Promise<void> {
    await this.changeMembership(groupId, async (tx) => {
      const target = await this.findMember(tx, groupId, targetId);
      if (target.role === "admin") {
        throw new ForbiddenException({ error: "forbidden", message: "Organisers can't be removed" } satisfies ApiError);
      }
      await this.assertFreeToGo(tx, groupId, targetId, "they");
      await this.releaseFromPlannedTrips(tx, groupId, targetId);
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

  // Money ties someone to the group: their share in a trip collecting or holding money, or a trip
  // they organise that isn't over yet (it would be left with nobody able to manage it).
  private async assertFreeToGo(tx: Tx, groupId: string, userId: string, who: "you" | "they"): Promise<void> {
    // A trip whose last day has passed counts as over, even if nobody has opened it since.
    await followCalendar(tx, eq(trips.groupId, groupId));
    const [onMoneyTrip] = await tx
      .select({ id: trips.id })
      .from(tripShares)
      .innerJoin(trips, eq(trips.id, tripShares.tripId))
      .where(and(eq(trips.groupId, groupId), eq(tripShares.userId, userId), inArray(trips.status, MONEY_STATUSES)))
      .limit(1);
    if (onMoneyTrip) {
      throw conflict(
        "on_money_trip",
        `${who === "you" ? "You're" : "They're"} going on a trip that's collecting or holding money. ` +
          "Leaving is possible once it's completed or cancelled.",
      );
    }

    const [organising] = await tx
      .select({ id: trips.id })
      .from(trips)
      .where(and(eq(trips.groupId, groupId), eq(trips.organiserId, userId), notInArray(trips.status, FINISHED_STATUSES)))
      .limit(1);
    if (organising) {
      throw conflict(
        "organises_trip",
        `${who === "you" ? "You organise" : "They organise"} a trip that isn't over yet. Complete or cancel it first.`,
      );
    }
  }

  // Off the "who's going" list of trips still being planned. (A custom split naming them then shows
  // as outdated in the funding plan, for the organiser to fix before funding starts.)
  private async releaseFromPlannedTrips(tx: Tx, groupId: string, userId: string): Promise<void> {
    const planned = tx
      .select({ id: trips.id })
      .from(trips)
      .where(and(eq(trips.groupId, groupId), inArray(trips.status, PLANNING_STATUSES)));
    await tx
      .delete(tripParticipants)
      .where(and(eq(tripParticipants.userId, userId), inArray(tripParticipants.tripId, planned)));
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
