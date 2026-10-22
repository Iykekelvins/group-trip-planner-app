import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { loginCodeRequests } from "../db/schema.js";
import { env } from "../env.js";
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

// Asks for a login code (the rate-limited route), then reads back which IP it was counted against.
async function countedIp(headers: Record<string, string>) {
  const email = `ip-${randomUUID()}@example.com`;
  const res = await fetch(`${baseUrl}/auth/code`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": "10.0.0.1", ...headers },
    body: JSON.stringify({ email }),
  });
  expect(res.status).toBe(202);
  const [row] = await db.select({ ip: loginCodeRequests.ip }).from(loginCodeRequests).where(eq(loginCodeRequests.email, email));
  return row!.ip;
}

describe("the visitor's IP, passed on by the web server", () => {
  it("counts against the visitor's IP when the web server sends it with the secret", async () => {
    expect(await countedIp({ "X-Client-IP": "203.0.113.7", "X-Client-IP-Secret": env.CLIENT_IP_SECRET! })).toBe("203.0.113.7");
    expect(await countedIp({ "X-Client-IP": "2001:db8::42", "X-Client-IP-Secret": env.CLIENT_IP_SECRET! })).toBe("2001:db8::42");
  });

  it("ignores it without the right secret, so callers can't pick their own IP", async () => {
    expect(await countedIp({ "X-Client-IP": "203.0.113.7" })).toBe("10.0.0.1");
    expect(await countedIp({ "X-Client-IP": "203.0.113.7", "X-Client-IP-Secret": "wrong" })).toBe("10.0.0.1");
    expect(await countedIp({ "X-Client-IP": "203.0.113.7", "X-Client-IP-Secret": `${env.CLIENT_IP_SECRET!.slice(0, -1)}x` })).toBe(
      "10.0.0.1",
    );
  });

  it("ignores anything that isn't an IP, even with the secret", async () => {
    expect(await countedIp({ "X-Client-IP": "everyone", "X-Client-IP-Secret": env.CLIENT_IP_SECRET! })).toBe("10.0.0.1");
  });
});
