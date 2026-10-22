import "server-only";
import type { ApiError } from "@trip/shared";
import { webEnv } from "./env";

export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error: ApiError };

type Options = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  token?: string;
  // Extra request headers, e.g. Idempotency-Key when starting a payment.
  headers?: Record<string, string>;
  // The visitor's IP (see visitorIp), for routes the API rate-limits per IP.
  clientIp?: string;
};

// The one place the web server calls the API. Errors come back as values, not exceptions, so
// forms can show the API's message (and per-field issues) next to the right input.
export async function api<T>(path: string, { method = "GET", body, token, headers, clientIp }: Options = {}): Promise<ApiResult<T>> {
  const { API_URL, CLIENT_IP_SECRET } = webEnv();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        // The API only believes X-Client-IP alongside the shared secret.
        ...(clientIp && CLIENT_IP_SECRET ? { "X-Client-IP": clientIp, "X-Client-IP-Secret": CLIENT_IP_SECRET } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 503, error: { error: "api_unreachable", message: "Can't reach the server. Try again in a moment." } };
  }

  // 204 No Content (logout, deletes) has no body to parse.
  const json: unknown = res.status === 204 ? undefined : await res.json().catch(() => undefined);
  if (res.ok) return { ok: true, status: res.status, data: json as T };
  const error = isApiError(json) ? json : { error: "internal", message: "Something went wrong. Please try again." };
  return { ok: false, status: res.status, error };
}

function isApiError(value: unknown): value is ApiError {
  return typeof value === "object" && value !== null && typeof (value as { error?: unknown }).error === "string";
}
