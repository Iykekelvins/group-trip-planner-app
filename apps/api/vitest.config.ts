import { defineConfig } from "vitest/config";

// Test-only value, not a real secret: tests never need your dev secret.
// Set here (not in test.env) so global setup in the main process sees it too.
process.env.JWT_SECRET ??= "test-only-jwt-secret-not-used-anywhere-else";

export default defineConfig({
  test: {
    dir: "src",
    globalSetup: ["src/test/global-setup.ts"],
  },
});
