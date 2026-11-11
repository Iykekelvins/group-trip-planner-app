import type { INestApplication } from "@nestjs/common";
import type { Me } from "@trip/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { organiserInterest, users } from "../db/schema.js";
import { anonymous, createUser } from "../test/client.js";
import { startTestApp } from "../test/start-test-app.js";

// "I'd like to organise trips": while groups are invite-only, people can say they want to run their
// own, for the app owner to follow up. One row per person, nothing sent anywhere.
let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, db } = await startTestApp());
});

afterAll(async () => {
  await app.close();
});

const saved = (userId: string) => db.select().from(organiserInterest).where(eq(organiserInterest.userId, userId));

describe("POST /me/organiser-interest", () => {
  it("saves who asked and what trips they run, and /me remembers it", async () => {
    const ada = await createUser({ baseUrl, db });
    expect((await ada.get<Me>("/me")).body.wantsToOrganise).toBe(false);

    const res = await ada.post("/me/organiser-interest", { tripKind: "  Paid group trips to Zanzibar, ~30 people  " });
    expect(res.status).toBe(204);

    expect(await saved(ada.user.id)).toEqual([
      expect.objectContaining({ userId: ada.user.id, tripKind: "Paid group trips to Zanzibar, ~30 people" }),
    ]);
    expect((await ada.get<Me>("/me")).body.wantsToOrganise).toBe(true);
  });

  it("works without saying what kind of trips", async () => {
    const ada = await createUser({ baseUrl, db });
    expect((await ada.post("/me/organiser-interest", {})).status).toBe(204);
    expect((await ada.post("/me/organiser-interest", { tripKind: "   " })).status).toBe(204);
    expect(await saved(ada.user.id)).toEqual([expect.objectContaining({ tripKind: null })]);
  });

  it("keeps the first answer if they ask again", async () => {
    const ada = await createUser({ baseUrl, db });
    await ada.post("/me/organiser-interest", { tripKind: "Family trips" });
    expect((await ada.post("/me/organiser-interest", { tripKind: "Something else" })).status).toBe(204);
    expect(await saved(ada.user.id)).toEqual([expect.objectContaining({ tripKind: "Family trips" })]);
  });

  it("refuses an over-long note, and anyone not logged in", async () => {
    const ada = await createUser({ baseUrl, db });
    const res = await ada.post("/me/organiser-interest", { tripKind: "x".repeat(201) });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ issues: { tripKind: ["Keep it under 200 characters"] } });
    expect(await saved(ada.user.id)).toEqual([]);

    expect((await anonymous(baseUrl).post("/me/organiser-interest", {})).status).toBe(401);
  });

  it("goes with the account when it's deleted", async () => {
    const ada = await createUser({ baseUrl, db });
    await ada.post("/me/organiser-interest", { tripKind: "Friends" });
    await db.delete(users).where(eq(users.id, ada.user.id));
    expect(await saved(ada.user.id)).toEqual([]);
  });
});
