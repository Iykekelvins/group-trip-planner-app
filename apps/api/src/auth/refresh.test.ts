import { createHash, randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import type { AuthTokens, VerifyCodeResponse } from "@trip/shared";
import { and, eq, isNull } from "drizzle-orm";
import { jwtVerify } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { refreshTokens } from "../db/schema.js";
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

const refresh = (refreshToken: string) => post("/auth/refresh", { refreshToken });

// Pretends a token's first use happened a while ago, to step past (or stay inside) the grace window.
async function usedSecondsAgo(refreshToken: string, seconds: number) {
  const tokenHash = createHash("sha256").update(refreshToken).digest("hex");
  await db
    .update(refreshTokens)
    .set({ usedAt: new Date(Date.now() - seconds * 1000) })
    .where(eq(refreshTokens.tokenHash, tokenHash));
}

describe("POST /auth/refresh", () => {
  it("swaps a refresh token for a new access token and a new refresh token", async () => {
    const session = await login();

    const res = await refresh(session.refreshToken);
    expect(res.status).toBe(200);
    const tokens = (await res.json()) as AuthTokens;
    expect(tokens.refreshToken).not.toBe(session.refreshToken);

    const { payload } = await jwtVerify(tokens.accessToken, new TextEncoder().encode(env.JWT_SECRET));
    expect(payload.sub).toBe(session.user.id);
  });

  it("keeps working across several rotations", async () => {
    let { refreshToken } = await login();
    for (let i = 0; i < 3; i++) {
      const res = await refresh(refreshToken);
      expect(res.status).toBe(200);
      ({ refreshToken } = (await res.json()) as AuthTokens);
    }
  });

  it("treats reuse of an old token as theft and ends the whole login", async () => {
    const session = await login();
    const { refreshToken: newest } = (await (await refresh(session.refreshToken)).json()) as AuthTokens;
    await usedSecondsAgo(session.refreshToken, 31);

    // Someone replays the first, already-used token, past the grace window...
    const replay = await refresh(session.refreshToken);
    expect(replay.status).toBe(401);
    expect(await replay.json()).toMatchObject({ error: "invalid_refresh_token" });

    // ...so even the legitimate newest token stops working.
    expect((await refresh(newest)).status).toBe(401);
  });

  it("lets simultaneous refreshes with the same token all succeed (two tabs, page prefetches)", async () => {
    const { refreshToken } = await login();
    const results = await Promise.all([refresh(refreshToken), refresh(refreshToken), refresh(refreshToken)]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);

    // Each got its own replacement, and the login carries on with any of them.
    const tokens = await Promise.all(results.map(async (r) => ((await r.json()) as AuthTokens).refreshToken));
    expect(new Set(tokens).size).toBe(3);
    for (const token of tokens) expect((await refresh(token)).status).toBe(200);
  });

  it("allows a used token again only within 30 seconds", async () => {
    const { refreshToken } = await login();
    await refresh(refreshToken);

    await usedSecondsAgo(refreshToken, 25);
    expect((await refresh(refreshToken)).status).toBe(200);
    await usedSecondsAgo(refreshToken, 31);
    expect((await refresh(refreshToken)).status).toBe(401);
  });

  it("rejects an expired token", async () => {
    const session = await login();
    await db
      .update(refreshTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(refreshTokens.userId, session.user.id));
    expect((await refresh(session.refreshToken)).status).toBe(401);
  });

  it("rejects a made-up token", async () => {
    expect((await refresh("not-a-real-token")).status).toBe(401);
  });

  it("never stores the token itself", async () => {
    const session = await login();
    const rows = await db.select().from(refreshTokens).where(eq(refreshTokens.userId, session.user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).not.toBe(session.refreshToken);
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("POST /auth/logout", () => {
  it("ends the login: the refresh token stops working", async () => {
    const session = await login();
    const res = await post("/auth/logout", { refreshToken: session.refreshToken });
    expect(res.status).toBe(204);
    expect((await refresh(session.refreshToken)).status).toBe(401);
  });

  it("also ends tokens issued later in the same login", async () => {
    const session = await login();
    const { refreshToken: rotated } = (await (await refresh(session.refreshToken)).json()) as AuthTokens;
    await post("/auth/logout", { refreshToken: rotated });
    expect((await refresh(rotated)).status).toBe(401);
  });

  it("doesn't affect the user's other logins (e.g. another phone)", async () => {
    const session = await login();
    // A second login for the same user: request a fresh code for the same email.
    const email = session.user.email!;
    await post("/auth/code", { email });
    const other = (await (await post("/auth/verify", { email, code: mailer.codes.get(email) })).json()) as VerifyCodeResponse;

    await post("/auth/logout", { refreshToken: session.refreshToken });
    expect((await refresh(other.refreshToken)).status).toBe(200);
  });

  it("also blocks the grace window: a just-used token can't revive the login", async () => {
    const session = await login();
    const { refreshToken: rotated } = (await (await refresh(session.refreshToken)).json()) as AuthTokens;
    await post("/auth/logout", { refreshToken: rotated });
    expect((await refresh(session.refreshToken)).status).toBe(401);
  });

  // Smoke test: the family lock in RefreshTokensService is what stops a refresh that races a logout
  // from leaving a live token behind; the requests rarely overlap closely enough to prove it.
  it("leaves no live token when a refresh races a logout", async () => {
    const session = await login();
    await Promise.all([refresh(session.refreshToken), post("/auth/logout", { refreshToken: session.refreshToken })]);
    const live = await db.select().from(refreshTokens).where(and(eq(refreshTokens.userId, session.user.id), isNull(refreshTokens.revokedAt)));
    expect(live).toEqual([]);
  });

  it("is safe to call twice or with an unknown token", async () => {
    const session = await login();
    expect((await post("/auth/logout", { refreshToken: session.refreshToken })).status).toBe(204);
    expect((await post("/auth/logout", { refreshToken: session.refreshToken })).status).toBe(204);
    expect((await post("/auth/logout", { refreshToken: "unknown" })).status).toBe(204);
  });
});
