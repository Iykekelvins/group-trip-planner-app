import { randomUUID } from "node:crypto";
import type { AuthUser, VerifyCodeResponse } from "@trip/shared";
import { signAccessToken } from "../auth/tokens.js";
import type { Db } from "../db/client.js";
import { users } from "../db/schema.js";
import type { CapturingMailer } from "./start-test-app.js";

export type TestResponse<T> = { status: number; body: T };

// A logged-in user making requests, like the web app will.
export type TestUser = {
  user: AuthUser;
  accessToken: string;
  get: <T = unknown>(path: string) => Promise<TestResponse<T>>;
  post: <T = unknown>(path: string, body?: unknown, headers?: Record<string, string>) => Promise<TestResponse<T>>;
  put: <T = unknown>(path: string, body?: unknown) => Promise<TestResponse<T>>;
  patch: <T = unknown>(path: string, body?: unknown) => Promise<TestResponse<T>>;
  del: <T = unknown>(path: string) => Promise<TestResponse<T>>;
};

async function send<T>(
  baseUrl: string,
  method: string,
  path: string,
  token?: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(token && { Authorization: `Bearer ${token}` }),
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : undefined) as T };
}

// A client acting as an already-logged-in user.
export function clientFor(baseUrl: string, user: AuthUser, accessToken: string): TestUser {
  return {
    user,
    accessToken,
    get: (path) => send(baseUrl, "GET", path, accessToken),
    post: (path, payload, headers) => send(baseUrl, "POST", path, accessToken, payload, headers),
    put: (path, payload) => send(baseUrl, "PUT", path, accessToken, payload),
    patch: (path, payload) => send(baseUrl, "PATCH", path, accessToken, payload),
    del: (path) => send(baseUrl, "DELETE", path, accessToken),
  };
}

export const uniqueEmail = () => `user-${randomUUID()}@example.com`;

// Signs up through the REAL login flow (2 requests). Use for tests about login itself;
// elsewhere, createUser is much faster.
export async function signUp(baseUrl: string, mailer: CapturingMailer, name = "Ada") {
  const email = uniqueEmail();
  await send(baseUrl, "POST", "/auth/code", undefined, { email });
  const { body } = await send<VerifyCodeResponse>(baseUrl, "POST", "/auth/verify", undefined, {
    email,
    code: mailer.codes.get(email),
    name,
  });
  return { ...clientFor(baseUrl, body.user, body.accessToken), refreshToken: body.refreshToken };
}

// Inserts a user straight into the database (1 round trip) with a token signed exactly like a
// real login's. For tests where how someone logged in doesn't matter.
export async function createUser({ baseUrl, db }: { baseUrl: string; db: Db }, name = "Ada"): Promise<TestUser> {
  const [user] = await db
    .insert(users)
    .values({ name, email: uniqueEmail() })
    .returning({ id: users.id, name: users.name, email: users.email });
  return clientFor(baseUrl, user!, await signAccessToken(user!.id));
}

// Requests with no login at all.
export const anonymous = (baseUrl: string) => ({
  get: <T = unknown>(path: string) => send<T>(baseUrl, "GET", path),
  post: <T = unknown>(path: string, body?: unknown) => send<T>(baseUrl, "POST", path, undefined, body),
});
