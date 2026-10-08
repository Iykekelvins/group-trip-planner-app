import { defineConfig } from "vitest/config";

// Test-only value, not a real secret: tests never need your dev secret.
// Set here (not in test.env) so global setup in the main process sees it too.
process.env.JWT_SECRET ??= "test-only-jwt-secret-not-used-anywhere-else";
// Tests act as one proxy in front of the API, so they can send X-Forwarded-For to simulate
// requests from different IPs (that's how Render's proxy delivers the real client IP).
process.env.TRUST_PROXY_HOPS ??= "1";

export default defineConfig({
  test: {
    dir: "src",
    globalSetup: ["src/test/global-setup.ts"],
    // Integration tests make several round trips to Neon (Frankfurt) each; 5s (the default) is too tight.
    testTimeout: 30_000,
    // beforeAll boots a whole Nest app per file; with many files starting in parallel, 10s
    // (the default) isn't always enough.
    hookTimeout: 30_000,
    // Tests inside a file run at the same time (up to 5). Safe because every test creates its own
    // users, groups and IPs and never relies on another test's data. Keep it that way.
    sequence: { concurrent: true },
  },
});
