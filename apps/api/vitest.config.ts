import { defineConfig } from "vitest/config";

// Tests use the local Postgres from docker-compose.yml (`docker compose up -d`), so they don't
// depend on the network. To run against a Neon branch instead, set DATABASE_URL in your shell:
// variables already set win over these defaults.
process.env.DATABASE_URL ??= "postgres://trip:trip@127.0.0.1:5499/trip_test";
// Test-only value, not a real secret: tests never need your dev secret.
// Set here (not in test.env) so global setup in the main process sees it too.
process.env.JWT_SECRET ??= "test-only-jwt-secret-not-used-anywhere-else";
// Test-only: tests sign their own webhook deliveries with this, exactly as Bachs would.
process.env.BACHS_WEBHOOK_SECRET ??= "whsec_test_only_not_a_real_secret";
// Test-only: tests send X-Client-IP with this, as the web server does.
process.env.CLIENT_IP_SECRET ??= "test-only-client-ip-secret-0123456789";
// Tests act as one proxy in front of the API, so they can send X-Forwarded-For to simulate
// requests from different IPs (that's how Render's proxy delivers the real client IP).
process.env.TRUST_PROXY_HOPS ??= "1";

export default defineConfig({
  test: {
    dir: "src",
    globalSetup: ["src/test/global-setup.ts"],
    // Generous for when DATABASE_URL points at Neon; local runs are far quicker than this.
    testTimeout: 30_000,
    // beforeAll boots a whole Nest app per file; with many files starting in parallel, 10s
    // (the default) isn't always enough.
    hookTimeout: 30_000,
    // Tests inside a file run at the same time (up to 5). Safe because every test creates its own
    // users, groups and IPs and never relies on another test's data. Keep it that way.
    sequence: { concurrent: true },
  },
});
