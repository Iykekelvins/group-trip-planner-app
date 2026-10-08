import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    dir: "src",
    globalSetup: ["src/test/global-setup.ts"],
  },
});
