import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { CreatedInvite, GroupDetail, GroupSummary } from "@trip/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { groups } from "../db/schema.js";
import { signUp, type TestUser } from "../test/client.js";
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

// A group created by `admin`, joined via invite by each of `memberNames`.
async function groupWith(...memberNames: string[]) {
  const admin = await signUp(baseUrl, mailer, "Ada");
  const { body: group } = await admin.post<GroupSummary>("/groups", { name: "Crew" });
  const { body: invite } = await admin.post<CreatedInvite>(`/groups/${group.id}/invites`);
  const members: TestUser[] = [];
  for (const name of memberNames) {
    const member = await signUp(baseUrl, mailer, name);
    await member.post(`/invites/${invite.token}/accept`);
    members.push(member);
  }
  return { group, admin, members };
}

const memberNames = async (user: TestUser, groupId: string) =>
  (await user.get<GroupDetail>(`/groups/${groupId}`)).body.members.map((m) => `${m.name}:${m.role}`);

describe("leaving", () => {
  it("removes the member, who then can't see the group", async () => {
    const { group, admin, members: [bola] } = await groupWith("Bola");

    expect((await bola!.del(`/groups/${group.id}/members/me`)).status).toBe(204);
    expect((await bola!.get(`/groups/${group.id}`)).status).toBe(404);
    expect(await memberNames(admin, group.id)).toEqual(["Ada:admin"]);
  });

  it("stops the last admin leaving while others remain", async () => {
    const { group, admin } = await groupWith("Bola");
    const res = await admin.del(`/groups/${group.id}/members/me`);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "last_admin", message: "Make someone else an admin before you leave" });
  });

  it("lets an admin leave once someone else is admin", async () => {
    const { group, admin, members: [bola] } = await groupWith("Bola");
    await admin.post(`/groups/${group.id}/members/${bola!.user.id}/admin`);
    expect((await admin.del(`/groups/${group.id}/members/me`)).status).toBe(204);
    expect(await memberNames(bola!, group.id)).toEqual(["Bola:admin"]);
  });

  it("deletes the group when the last member leaves", async () => {
    const { group, admin } = await groupWith();
    expect((await admin.del(`/groups/${group.id}/members/me`)).status).toBe(204);
    expect(await db.select().from(groups).where(eq(groups.id, group.id))).toHaveLength(0);
  });

  // Smoke test only: it can't force the two requests' checks to overlap (network timing decides),
  // and it passed even with the lock removed. The row lock in MembersService.changeMembership is
  // what prevents the race; this just checks the outcome when the requests do overlap.
  it("never leaves a group without an admin, even when both admins leave at once", async () => {
    const { group, admin, members: [bola, chidi] } = await groupWith("Bola", "Chidi");
    await admin.post(`/groups/${group.id}/members/${bola!.user.id}/admin`);

    const results = await Promise.all([
      admin.del(`/groups/${group.id}/members/me`),
      bola!.del(`/groups/${group.id}/members/me`),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 409]);

    const remaining = await memberNames(chidi!, group.id);
    expect(remaining.filter((m) => m.endsWith(":admin"))).toHaveLength(1);
  });
});

describe("removing members", () => {
  it("lets an admin remove a member", async () => {
    const { group, admin, members: [bola] } = await groupWith("Bola");
    expect((await admin.del(`/groups/${group.id}/members/${bola!.user.id}`)).status).toBe(204);
    expect((await bola!.get(`/groups/${group.id}`)).status).toBe(404);
  });

  it("is admins only", async () => {
    const { group, admin, members: [bola] } = await groupWith("Bola");
    const res = await bola!.del(`/groups/${group.id}/members/${admin.user.id}`);
    expect(res.status).toBe(403);
    expect(await memberNames(admin, group.id)).toEqual(["Ada:admin", "Bola:member"]);
  });

  it("doesn't let one admin remove another", async () => {
    const { group, admin, members: [bola] } = await groupWith("Bola");
    await admin.post(`/groups/${group.id}/members/${bola!.user.id}/admin`);
    const res = await bola!.del(`/groups/${group.id}/members/${admin.user.id}`);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: "forbidden", message: "Admins can't be removed" });
  });

  it("returns 404 for someone who isn't a member, or a malformed id", async () => {
    const { group, admin } = await groupWith();
    const outsider = await signUp(baseUrl, mailer, "Outsider");
    expect((await admin.del(`/groups/${group.id}/members/${outsider.user.id}`)).status).toBe(404);
    expect((await admin.del(`/groups/${group.id}/members/${randomUUID()}`)).status).toBe(404);
    expect((await admin.del(`/groups/${group.id}/members/not-a-uuid`)).status).toBe(404);
  });
});

describe("making someone admin", () => {
  it("promotes a member, and is harmless to repeat", async () => {
    const { group, admin, members: [bola] } = await groupWith("Bola");
    expect((await admin.post(`/groups/${group.id}/members/${bola!.user.id}/admin`)).status).toBe(204);
    expect((await admin.post(`/groups/${group.id}/members/${bola!.user.id}/admin`)).status).toBe(204);
    expect(await memberNames(admin, group.id)).toEqual(["Ada:admin", "Bola:admin"]);
  });

  it("is admins only", async () => {
    const { group, members: [bola, chidi] } = await groupWith("Bola", "Chidi");
    expect((await bola!.post(`/groups/${group.id}/members/${chidi!.user.id}/admin`)).status).toBe(403);
  });
});
