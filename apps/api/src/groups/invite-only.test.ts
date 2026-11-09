import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { GroupSummary, Me } from "@trip/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signAccessToken } from "../auth/tokens.js";
import type { Db } from "../db/client.js";
import { groupMembers, users } from "../db/schema.js";
import { clientFor, createUser, type TestUser } from "../test/client.js";
import { startTestApp } from "../test/start-test-app.js";

// Groups are invite-only: every payment lands in one Bachs account, so only the emails in
// GROUP_CREATORS may start a group. Everyone else joins by invite and uses the app fully.
let app: INestApplication;
let baseUrl: string;
let db: Db;
let kelvin: TestUser;
const kelvinsEmail = `kelvin-${randomUUID()}@example.com`;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp({ groupCreators: [kelvinsEmail] }));
  const [user] = await db
    .insert(users)
    .values({ name: "Kelvin", email: kelvinsEmail })
    .returning({ id: users.id, name: users.name, email: users.email });
  kelvin = clientFor(baseUrl, user!, await signAccessToken(user!.id));
});

afterAll(async () => {
  await app.close();
});

describe("starting a group", () => {
  it("is allowed for an email on the list", async () => {
    const res = await kelvin.post<GroupSummary>("/groups", { name: "Lagos Crew" });
    expect(res.status).toBe(201);
    expect(res.body.myRole).toBe("admin");
  });

  it("is refused for anyone else, with a way in", async () => {
    const ada = await createUser({ baseUrl, db });
    const res = await ada.post("/groups", { name: "Ada's crew" });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      error: "groups_invite_only",
      message: "Groups are invite-only for now. Ask a friend for an invite link.",
    });
    expect((await ada.get<GroupSummary[]>("/groups")).body).toEqual([]);
  });

  it("doesn't stop anyone joining and using a group they're invited to", async () => {
    const { body: group } = await kelvin.post<GroupSummary>("/groups", { name: "Accra trip" });
    const ada = await createUser({ baseUrl, db });
    await db.insert(groupMembers).values({ groupId: group.id, userId: ada.user.id, role: "member" });
    expect((await ada.get(`/groups/${group.id}`)).status).toBe(200);
  });
});

describe("GET /me", () => {
  it("says who may start groups", async () => {
    expect((await kelvin.get<Me>("/me")).body.canCreateGroups).toBe(true);
    const ada = await createUser({ baseUrl, db });
    expect((await ada.get<Me>("/me")).body.canCreateGroups).toBe(false);
  });
});
