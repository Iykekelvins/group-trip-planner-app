import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { ApiError, CreatedInvite, GroupSummary, InvitePreview } from "@trip/shared";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { groupInvites, groupMembers, groups } from "../db/schema.js";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

// Unknown, expired and revoked links all look the same.
const invalidInvite = () =>
  new NotFoundException({
    error: "invite_invalid",
    message: "This invite link has expired or been replaced. Ask the group for a new one.",
  } satisfies ApiError);

const memberCount = sql<number>`(select count(*) from ${groupMembers} where ${groupMembers.groupId} = ${groups.id})::int`;

@Injectable()
export class InvitesService {
  constructor(@Inject(DB) private readonly db: Db) {}

  // Replaces the group's link: the old one stops working the moment the new one exists.
  async create(groupId: string, userId: string): Promise<CreatedInvite> {
    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

    await this.db.transaction(async (tx) => {
      // Row lock on the group: a second "new link" for the same group waits here until this
      // transaction ends, so two requests can't both revoke-then-insert and leave two live links.
      // (NO KEY UPDATE: we don't change the group's id, so rows pointing at it can still be inserted.)
      await tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId)).for("no key update");

      await tx
        .update(groupInvites)
        .set({ revokedAt: new Date() })
        .where(and(eq(groupInvites.groupId, groupId), isNull(groupInvites.revokedAt)));
      await tx.insert(groupInvites).values({ groupId, tokenHash: hashToken(token), createdBy: userId, expiresAt });
    });

    return { token, expiresAt: expiresAt.toISOString() };
  }

  async revoke(groupId: string): Promise<void> {
    await this.db
      .update(groupInvites)
      .set({ revokedAt: new Date() })
      .where(and(eq(groupInvites.groupId, groupId), isNull(groupInvites.revokedAt)));
  }

  async preview(token: string): Promise<InvitePreview> {
    const [invite] = await this.db
      .select({ groupName: groups.name, memberCount, expiresAt: groupInvites.expiresAt })
      .from(groupInvites)
      .innerJoin(groups, eq(groups.id, groupInvites.groupId))
      .where(this.isValid(token));
    if (!invite) throw invalidInvite();
    return { ...invite, expiresAt: invite.expiresAt.toISOString() };
  }

  // Joining twice is harmless: the existing membership (and role) is kept.
  async accept(token: string, userId: string): Promise<GroupSummary> {
    const [invite] = await this.db
      .select({ groupId: groupInvites.groupId })
      .from(groupInvites)
      .where(this.isValid(token));
    if (!invite) throw invalidInvite();

    await this.db
      .insert(groupMembers)
      .values({ groupId: invite.groupId, userId, role: "member" })
      .onConflictDoNothing();

    const [summary] = await this.db
      .select({ id: groups.id, name: groups.name, myRole: groupMembers.role, memberCount })
      .from(groupMembers)
      .innerJoin(groups, eq(groups.id, groupMembers.groupId))
      .where(and(eq(groupMembers.groupId, invite.groupId), eq(groupMembers.userId, userId)));
    return summary!;
  }

  private isValid(token: string) {
    return and(
      eq(groupInvites.tokenHash, hashToken(token)),
      isNull(groupInvites.revokedAt),
      gt(groupInvites.expiresAt, new Date()),
    );
  }
}
