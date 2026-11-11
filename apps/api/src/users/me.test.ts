import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { VerifyCodeResponse } from "@trip/shared";
import { eq } from "drizzle-orm";
import { SignJWT, UnsecuredJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { users } from "../db/schema.js";
import { env } from "../env.js";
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

function post(path: string, body: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function login(): Promise<VerifyCodeResponse> {
  const email = `user-${randomUUID()}@example.com`;
  await post("/auth/code", { email });
  const res = await post("/auth/verify", { email, code: mailer.codes.get(email), name: "Ada" });
  return (await res.json()) as VerifyCodeResponse;
}

const getMe = (authorization?: string) =>
  fetch(`${baseUrl}/me`, { headers: authorization ? { Authorization: authorization } : {} });

describe("GET /me", () => {
  it("returns the logged-in user", async () => {
    const session = await login();
    const res = await getMe(`Bearer ${session.accessToken}`);
    expect(res.status).toBe(200);
    // Anyone may start groups here: the test app has no GROUP_CREATORS list (see invite-only.test.ts).
    expect(await res.json()).toEqual({ ...session.user, canCreateGroups: true, wantsToOrganise: false });
  });

  it("requires a token", async () => {
    const res = await getMe();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized", message: "Please log in" });
  });

  it("rejects a token that isn't a Bearer token or isn't a JWT", async () => {
    const session = await login();
    expect((await getMe(session.accessToken)).status).toBe(401);
    expect((await getMe("Bearer not-a-jwt")).status).toBe(401);
  });

  it("rejects a token signed with a different secret (a forgery)", async () => {
    const { user } = await login();
    const forged = await new SignJWT()
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setExpirationTime("15m")
      .sign(new TextEncoder().encode("attacker-guessed-secret-attacker-guessed"));
    expect((await getMe(`Bearer ${forged}`)).status).toBe(401);
  });

  it('rejects an unsigned "alg: none" token', async () => {
    const { user } = await login();
    const unsigned = new UnsecuredJWT().setSubject(user.id).setExpirationTime("15m").encode();
    expect((await getMe(`Bearer ${unsigned}`)).status).toBe(401);
  });

  it("rejects an expired token", async () => {
    const { user } = await login();
    const expired = await new SignJWT()
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(env.JWT_SECRET));
    expect((await getMe(`Bearer ${expired}`)).status).toBe(401);
  });

  it("rejects a valid token for an account that no longer exists", async () => {
    const session = await login();
    await db.delete(users).where(eq(users.id, session.user.id));
    expect((await getMe(`Bearer ${session.accessToken}`)).status).toBe(401);
  });
});
