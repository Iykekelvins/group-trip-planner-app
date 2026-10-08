import type { INestApplication } from "@nestjs/common";
import type { CreatedInvite, GroupDetail, GroupSummary, InvitePreview } from "@trip/shared";
import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { groupInvites } from "../db/schema.js";
import { anonymous, signUp, type TestUser } from "../test/client.js";
import { type CapturingMailer, startTestApp } from "../test/start-test-app.js";

let app: INestApplication;
let baseUrl: string;
let mailer: CapturingMailer;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, mailer } = await startTestApp());
  db = app.get<Db>(DB);
});

afterAll(async () => {
  await app.close();
});

// An admin with a fresh group and a live invite link.
async function groupWithInvite(name = "Lagos Crew") {
  const admin = await signUp(baseUrl, mailer, "Ada");
  const { body: group } = await admin.post<GroupSummary>("/groups", { name });
  const { body: invite } = await admin.post<CreatedInvite>(`/groups/${group.id}/invites`);
  return { admin, group, invite };
}

const join = (user: TestUser, token: string) => user.post<GroupSummary>(`/invites/${token}/accept`);

describe("creating invite links", () => {
  it("gives an admin a link that lasts 7 days", async () => {
    const admin = await signUp(baseUrl, mailer);
    const { body: group } = await admin.post<GroupSummary>("/groups", { name: "Crew" });

    const res = await admin.post<CreatedInvite>(`/groups/${group.id}/invites`);
    expect(res.status).toBe(201);
    expect(res.body.token.length).toBeGreaterThanOrEqual(43);
    const days = (new Date(res.body.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeCloseTo(7, 1);
  });

  it("is admins only: members get 403, outsiders 404", async () => {
    const { group, invite } = await groupWithInvite();
    const member = await signUp(baseUrl, mailer, "Bola");
    await join(member, invite.token);
    const outsider = await signUp(baseUrl, mailer, "Outsider");

    const asMember = await member.post(`/groups/${group.id}/invites`);
    expect(asMember.status).toBe(403);
    expect(asMember.body).toEqual({ error: "forbidden", message: "Only group admins can do that" });
    expect((await member.del(`/groups/${group.id}/invites`)).status).toBe(403);
    expect((await outsider.post(`/groups/${group.id}/invites`)).status).toBe(404);
  });

  it("replaces the old link: only the newest works", async () => {
    const { admin, group, invite: old } = await groupWithInvite();
    const { body: fresh } = await admin.post<CreatedInvite>(`/groups/${group.id}/invites`);

    expect((await anonymous(baseUrl).get(`/invites/${old.token}`)).status).toBe(404);
    expect((await anonymous(baseUrl).get(`/invites/${fresh.token}`)).status).toBe(200);
  });

  it("leaves exactly one live link when an admin double-taps", async () => {
    const { admin, group } = await groupWithInvite();
    const results = await Promise.all(
      Array.from({ length: 3 }, () => admin.post<CreatedInvite>(`/groups/${group.id}/invites`)),
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201]);

    const live = await db
      .select()
      .from(groupInvites)
      .where(and(eq(groupInvites.groupId, group.id), isNull(groupInvites.revokedAt)));
    expect(live).toHaveLength(1);
  });

  it("stores only a hash of the token", async () => {
    const { group, invite } = await groupWithInvite();
    const rows = await db.select().from(groupInvites).where(eq(groupInvites.groupId, group.id));
    expect(rows.map((r) => r.tokenHash)).not.toContain(invite.token);
  });
});

describe("previewing a link", () => {
  it("shows the group name and size to anyone, without logging in", async () => {
    const { invite } = await groupWithInvite("Lagos Crew");
    const res = await anonymous(baseUrl).get<InvitePreview>(`/invites/${invite.token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ groupName: "Lagos Crew", memberCount: 1, expiresAt: invite.expiresAt });
  });

  it("rejects unknown, revoked and expired links the same way", async () => {
    const revoked = await groupWithInvite();
    await revoked.admin.del(`/groups/${revoked.group.id}/invites`);

    const expired = await groupWithInvite();
    await db
      .update(groupInvites)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(groupInvites.groupId, expired.group.id));

    for (const token of ["made-up-token", revoked.invite.token, expired.invite.token]) {
      const res = await anonymous(baseUrl).get(`/invites/${token}`);
      expect(res.status).toBe(404);
      expect(res.body).toMatchObject({ error: "invite_invalid" });
    }
  });
});

describe("accepting a link", () => {
  it("joins the group as a member", async () => {
    const { admin, group, invite } = await groupWithInvite();
    const bola = await signUp(baseUrl, mailer, "Bola");

    const res = await join(bola, invite.token);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: group.id, name: group.name, myRole: "member", memberCount: 2 });

    const { body: detail } = await admin.get<GroupDetail>(`/groups/${group.id}`);
    expect(detail.members.map((m) => m.name)).toEqual(["Ada", "Bola"]);
  });

  it("is harmless to accept twice, and never demotes an admin", async () => {
    const { admin, invite } = await groupWithInvite();
    const bola = await signUp(baseUrl, mailer, "Bola");
    await join(bola, invite.token);

    expect((await join(bola, invite.token)).body).toMatchObject({ myRole: "member", memberCount: 2 });
    expect((await join(admin, invite.token)).body).toMatchObject({ myRole: "admin", memberCount: 2 });
  });

  it("doesn't work with a revoked link", async () => {
    const { admin, group, invite } = await groupWithInvite();
    await admin.del(`/groups/${group.id}/invites`);
    const bola = await signUp(baseUrl, mailer, "Bola");
    expect((await join(bola, invite.token)).status).toBe(404);
    expect((await bola.get(`/groups/${group.id}`)).status).toBe(404);
  });

  it("requires login", async () => {
    const { invite } = await groupWithInvite();
    expect((await anonymous(baseUrl).post(`/invites/${invite.token}/accept`)).status).toBe(401);
  });
});
