import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { GroupDetail, GroupSummary } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { groupMembers } from "../db/schema.js";
import { anonymous, createUser } from "../test/client.js";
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

describe("POST /groups", () => {
  it("creates a group with the creator as its admin", async () => {
    const ada = await createUser({ baseUrl, db });
    const res = await ada.post<GroupSummary>("/groups", { name: "  Lagos Crew  " });

    expect(res.status).toBe(201);
    const { id, ...rest } = res.body;
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(rest).toEqual({ name: "Lagos Crew", myRole: "admin", memberCount: 1 });
  });

  it("requires a name", async () => {
    const ada = await createUser({ baseUrl, db });
    const res = await ada.post("/groups", { name: "   " });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: "validation", issues: { name: ["Give the group a name"] } });
  });

  it("requires login", async () => {
    expect((await anonymous(baseUrl).post("/groups", { name: "Crew" })).status).toBe(401);
  });
});

describe("GET /groups", () => {
  it("lists only my groups", async () => {
    const ada = await createUser({ baseUrl, db });
    const bola = await createUser({ baseUrl, db }, "Bola");
    await ada.post("/groups", { name: "Ada's group" });
    await bola.post("/groups", { name: "Bola's group" });

    const res = await ada.get<GroupSummary[]>("/groups");
    expect(res.body.map((g) => g.name)).toEqual(["Ada's group"]);
  });
});

describe("GET /groups/:groupId", () => {
  it("shows a member the group and its members", async () => {
    const ada = await createUser({ baseUrl, db });
    const bola = await createUser({ baseUrl, db }, "Bola");
    const { body: group } = await ada.post<GroupSummary>("/groups", { name: "Crew" });
    // Inserted directly: joining through an invite link is tested in invites.test.ts.
    await db.insert(groupMembers).values({ groupId: group.id, userId: bola.user.id });

    const res = await bola.get<GroupDetail>(`/groups/${group.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: "Crew", myRole: "member", memberCount: 2 });
    expect(res.body.members.map((m) => [m.name, m.role])).toEqual([
      ["Ada", "admin"],
      ["Bola", "member"],
    ]);
  });

  it("looks the same to a non-member as a group that doesn't exist", async () => {
    const ada = await createUser({ baseUrl, db });
    const outsider = await createUser({ baseUrl, db }, "Outsider");
    const { body: group } = await ada.post<GroupSummary>("/groups", { name: "Private" });

    const realGroup = await outsider.get(`/groups/${group.id}`);
    const noSuchGroup = await outsider.get(`/groups/${randomUUID()}`);
    const malformedId = await outsider.get("/groups/not-a-uuid");

    for (const res of [realGroup, noSuchGroup, malformedId]) {
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "not_found", message: "Group not found" });
    }
  });

  it("requires login", async () => {
    const ada = await createUser({ baseUrl, db });
    const { body: group } = await ada.post<GroupSummary>("/groups", { name: "Crew" });
    expect((await anonymous(baseUrl).get(`/groups/${group.id}`)).status).toBe(401);
  });
});
