import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { loginCodes } from "../db/schema.js";
import { startTestApp } from "../test/start-test-app.js";

let app: INestApplication;
let baseUrl: string;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl } = await startTestApp());
  db = app.get<Db>(DB);
});

afterAll(async () => {
  await app.close();
});

// Tests share the test database, so each uses its own email instead of cleaning up.
const uniqueEmail = () => `user-${randomUUID()}@example.com`;

function requestCode(email: unknown) {
  return fetch(`${baseUrl}/auth/code`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
}

const codesFor = (email: string) => db.select().from(loginCodes).where(eq(loginCodes.email, email));

describe("POST /auth/code", () => {
  it("stores a hashed, expiring code", async () => {
    const email = uniqueEmail();
    const res = await requestCode(email);

    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ status: "sent" });

    const [row, ...rest] = await codesFor(email);
    expect(rest).toHaveLength(0);
    expect(row?.codeHash).toMatch(/^[0-9a-f]{64}$/); // a SHA-256 hash, not a 6-digit code
    expect(row?.expiresAt.getTime()).toBeGreaterThan(Date.now());
    expect(row?.attempts).toBe(0);
  });

  it("normalises the email", async () => {
    const email = uniqueEmail();
    await requestCode(`  ${email.toUpperCase()}  `);
    expect(await codesFor(email)).toHaveLength(1);
  });

  it("keeps only the newest code per email", async () => {
    const email = uniqueEmail();
    await requestCode(email);
    await requestCode(email);
    expect(await codesFor(email)).toHaveLength(1);
  });

  it("rejects an invalid email in the ApiError shape", async () => {
    const res = await requestCode("not-an-email");
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "validation", issues: { email: [expect.any(String)] } });
  });
});
