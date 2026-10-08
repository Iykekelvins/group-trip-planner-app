import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { ApiError, VerifyCodeResponse } from "@trip/shared";
import { eq } from "drizzle-orm";
import { jwtVerify } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { loginCodes, users } from "../db/schema.js";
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

const uniqueEmail = () => `user-${randomUUID()}@example.com`;

function post(path: string, body: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function requestCode(email: string): Promise<string> {
  await post("/auth/code", { email });
  return mailer.codes.get(email)!;
}

// A 6-digit code that is guaranteed not to be the real one.
const wrongCode = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");

describe("POST /auth/verify", () => {
  it("creates the account on first login and returns a signed access token", async () => {
    const email = uniqueEmail();
    const code = await requestCode(email);

    const res = await post("/auth/verify", { email, code, name: "Ada" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as VerifyCodeResponse;
    expect(body.user).toMatchObject({ name: "Ada", email });

    const { payload } = await jwtVerify(body.accessToken, new TextEncoder().encode(env.JWT_SECRET));
    expect(payload.sub).toBe(body.user.id);
    expect(payload.exp! - payload.iat!).toBe(15 * 60);

    const [user] = await db.select().from(users).where(eq(users.email, email));
    expect(user?.id).toBe(body.user.id);
  });

  it("asks a new user for their name without using up the code", async () => {
    const email = uniqueEmail();
    const code = await requestCode(email);

    const noName = await post("/auth/verify", { email, code });
    expect(noName.status).toBe(400);
    expect(((await noName.json()) as ApiError).issues).toHaveProperty("name");

    const withName = await post("/auth/verify", { email, code, name: "Ada" });
    expect(withName.status).toBe(200);
  });

  it("logs an existing user back in without a name, as the same account", async () => {
    const email = uniqueEmail();
    const first = (await (await post("/auth/verify", { email, code: await requestCode(email), name: "Ada" })).json()) as VerifyCodeResponse;
    const again = (await (await post("/auth/verify", { email, code: await requestCode(email) })).json()) as VerifyCodeResponse;
    expect(again.user.id).toBe(first.user.id);
  });

  it("rejects a wrong code", async () => {
    const email = uniqueEmail();
    const code = await requestCode(email);
    const res = await post("/auth/verify", { email, code: wrongCode(code), name: "Ada" });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: "invalid_code" });
  });

  it("locks the code after 5 attempts, even for the right code", async () => {
    const email = uniqueEmail();
    const code = await requestCode(email);
    for (let i = 0; i < 5; i++) {
      await post("/auth/verify", { email, code: wrongCode(code), name: "Ada" });
    }
    const res = await post("/auth/verify", { email, code, name: "Ada" });
    expect(res.status).toBe(401);
  });

  it("counts parallel guesses: 10 at once still lock the code at 5", async () => {
    const email = uniqueEmail();
    const code = await requestCode(email);
    await Promise.all(Array.from({ length: 10 }, () => post("/auth/verify", { email, code: wrongCode(code), name: "Ada" })));
    const [row] = await db.select().from(loginCodes).where(eq(loginCodes.email, email));
    expect(row?.attempts).toBe(5);
  });

  it("only accepts a code once", async () => {
    const email = uniqueEmail();
    const code = await requestCode(email);
    expect((await post("/auth/verify", { email, code, name: "Ada" })).status).toBe(200);
    expect((await post("/auth/verify", { email, code, name: "Ada" })).status).toBe(401);
  });

  it("rejects an expired code", async () => {
    const email = uniqueEmail();
    const code = await requestCode(email);
    await db.update(loginCodes).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(loginCodes.email, email));
    expect((await post("/auth/verify", { email, code, name: "Ada" })).status).toBe(401);
  });

  it("rejects a code requested for a different email", async () => {
    const code = await requestCode(uniqueEmail());
    const res = await post("/auth/verify", { email: uniqueEmail(), code, name: "Ada" });
    expect(res.status).toBe(401);
  });
});
