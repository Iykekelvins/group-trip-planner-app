import "server-only";

// Server-side settings. None of these start with NEXT_PUBLIC_, so none reach the browser:
// the browser only ever talks to this Next app, and this app talks to the API.
export type WebEnv = { API_URL: string; CLIENT_IP_SECRET: string | undefined };

let cached: WebEnv | undefined;

// Read lazily so `next build` doesn't need production values; instrumentation.ts calls it at
// server start, so a bad value still stops the server before it serves anything.
export function webEnv(): WebEnv {
  if (cached) return cached;
  const production = process.env.NODE_ENV === "production";

  // .trim(): a pasted leading space broke a production URL once.
  const raw = process.env.API_URL?.trim() || "http://localhost:8000";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Invalid environment: API_URL is not a URL");
  }
  // Tokens travel on every API call, so production must use TLS. localhost is exempt so
  // `next start` can be tried against a local API.
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (production && url.protocol !== "https:" && !local) {
    throw new Error("Invalid environment: API_URL must be https in production");
  }

  // Shared with the API so it trusts the visitor IP we pass on (see lib/api.ts). Without it in
  // production, every visitor would share this server's IP for the API's rate limits.
  const secret = process.env.CLIENT_IP_SECRET?.trim() || undefined;
  if (secret && secret.length < 32) throw new Error("Invalid environment: CLIENT_IP_SECRET needs at least 32 characters");
  if (production && !secret && !local) throw new Error("Invalid environment: production needs CLIENT_IP_SECRET");

  cached = { API_URL: url.origin, CLIENT_IP_SECRET: secret };
  return cached;
}
