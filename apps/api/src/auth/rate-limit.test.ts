import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { loginCodeRequests } from "../db/schema.js";
import { type CapturingMailer, startTestApp } from "../test/start-test-app.js";
import type { RateLimit } from "./login-code-limits.js";

// Small limits keep the tests quick; the logic is the same as the real ones.
const LIMITS: RateLimit[] = [
  { scope: "email", windowSeconds: 60, max: 1 },
  { scope: "email", windowSeconds: 3600, max: 3 },
  { scope: "ip", windowSeconds: 3600, max: 3 },
];

let app: INestApplication;
let baseUrl: string;
let mailer: CapturingMailer;
let db: Db;

beforeAll(async () => {
  ({ app, baseUrl, mailer } = await startTestApp({ loginCodeLimits: LIMITS }));
  db = app.get<Db>(DB);
});

afterAll(async () => {
  await app.close();
});

const uniqueEmail = () => `user-${randomUUID()}@example.com`;
// Each test pretends to come from its own IP, so tests don't use up each other's limits.
const uniqueIp = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 256)).join(".")}`;

function requestCode(email: string, ip: string) {
  return fetch(`${baseUrl}/auth/code`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: JSON.stringify({ email }),
  });
}

// Moves an email's logged requests into the past, as if time had passed.
const ageRequests = (email: string, seconds: number) =>
  db
    .update(loginCodeRequests)
    .set({ createdAt: sql`${loginCodeRequests.createdAt} - make_interval(secs => ${seconds})` })
    .where(eq(loginCodeRequests.email, email));

describe("POST /auth/code rate limits", () => {
  it("allows one code per email per minute", async () => {
    const email = uniqueEmail();
    const ip = uniqueIp();
    expect((await requestCode(email, ip)).status).toBe(202);
    const firstCode = mailer.codes.get(email);

    const blocked = await requestCode(email, ip);
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toEqual({
      error: "rate_limited",
      message: "Too many code requests. Try again in a minute.",
    });
    // No new code was sent: the first one still stands.
    expect(mailer.codes.get(email)).toBe(firstCode);
  });

  it("allows another code once the minute has passed", async () => {
    const email = uniqueEmail();
    const ip = uniqueIp();
    await requestCode(email, ip);
    await ageRequests(email, 61);
    expect((await requestCode(email, ip)).status).toBe(202);
  });

  it("caps codes per email per hour, across minutes", async () => {
    const email = uniqueEmail();
    const ip = uniqueIp();
    for (let i = 0; i < 3; i++) {
      expect((await requestCode(email, ip)).status).toBe(202);
      await ageRequests(email, 61);
    }
    const blocked = await requestCode(email, ip);
    expect(blocked.status).toBe(429);
    expect(await blocked.json()).toMatchObject({ message: "Too many code requests. Try again in an hour." });
  });

  it("caps requests per IP, across different emails", async () => {
    const ip = uniqueIp();
    for (let i = 0; i < 3; i++) {
      expect((await requestCode(uniqueEmail(), ip)).status).toBe(202);
    }
    expect((await requestCode(uniqueEmail(), ip)).status).toBe(429);
    // Someone on a different IP is unaffected.
    expect((await requestCode(uniqueEmail(), uniqueIp())).status).toBe(202);
  });

  it("doesn't count blocked requests", async () => {
    const email = uniqueEmail();
    const ip = uniqueIp();
    await requestCode(email, ip);
    await requestCode(email, ip); // blocked
    await requestCode(email, ip); // blocked
    const logged = await db.select().from(loginCodeRequests).where(eq(loginCodeRequests.email, email));
    expect(logged).toHaveLength(1);
  });

  it("lets exactly one of several simultaneous requests through", async () => {
    const email = uniqueEmail();
    const ip = uniqueIp();
    const statuses = (await Promise.all(Array.from({ length: 5 }, () => requestCode(email, ip)))).map((r) => r.status);
    expect(statuses.filter((s) => s === 202)).toHaveLength(1);
    expect(statuses.filter((s) => s === 429)).toHaveLength(4);
  });
});
