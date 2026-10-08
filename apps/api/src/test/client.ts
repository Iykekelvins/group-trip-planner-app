import { randomUUID } from "node:crypto";
import type { VerifyCodeResponse } from "@trip/shared";
import type { CapturingMailer } from "./start-test-app.js";

export type TestResponse<T> = { status: number; body: T };

// A logged-in user making requests, like the web app will.
export type TestUser = VerifyCodeResponse & {
  get: <T = unknown>(path: string) => Promise<TestResponse<T>>;
  post: <T = unknown>(path: string, body?: unknown) => Promise<TestResponse<T>>;
  put: <T = unknown>(path: string, body?: unknown) => Promise<TestResponse<T>>;
  patch: <T = unknown>(path: string, body?: unknown) => Promise<TestResponse<T>>;
  del: <T = unknown>(path: string) => Promise<TestResponse<T>>;
};

async function send<T>(baseUrl: string, method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : undefined) as T };
}

// Signs up a brand-new user through the real login flow and returns a client acting as them.
export async function signUp(baseUrl: string, mailer: CapturingMailer, name = "Ada"): Promise<TestUser> {
  const email = `user-${randomUUID()}@example.com`;
  await send(baseUrl, "POST", "/auth/code", undefined, { email });
  const { body } = await send<VerifyCodeResponse>(baseUrl, "POST", "/auth/verify", undefined, {
    email,
    code: mailer.codes.get(email),
    name,
  });
  return {
    ...body,
    get: (path) => send(baseUrl, "GET", path, body.accessToken),
    post: (path, payload) => send(baseUrl, "POST", path, body.accessToken, payload),
    put: (path, payload) => send(baseUrl, "PUT", path, body.accessToken, payload),
    patch: (path, payload) => send(baseUrl, "PATCH", path, body.accessToken, payload),
    del: (path) => send(baseUrl, "DELETE", path, body.accessToken),
  };
}

// Requests with no login at all.
export const anonymous = (baseUrl: string) => ({
  get: <T = unknown>(path: string) => send<T>(baseUrl, "GET", path),
  post: <T = unknown>(path: string, body?: unknown) => send<T>(baseUrl, "POST", path, undefined, body),
});
