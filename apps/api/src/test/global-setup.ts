import { setTimeout as sleep } from "node:timers/promises";
import { runMigrations } from "../db/migrations.js";
import { env } from "../env.js";

const errorText = (error: unknown) =>
  error instanceof Error ? JSON.stringify(error, Object.getOwnPropertyNames(error)) : String(error);

// Runs once before all test files: brings the test database up to the latest schema.
export default async function setup() {
  for (let attempt = 1; ; attempt++) {
    try {
      await runMigrations(env.DATABASE_URL);
      return;
    } catch (error) {
      const text = errorText(error);
      // Nothing listening: almost always the local test database isn't running.
      if (text.includes("ECONNREFUSED") && env.DATABASE_URL.includes("127.0.0.1:5499")) {
        throw new Error("The test database isn't running. Start it with: docker compose up -d", { cause: error });
      }
      // EAI_AGAIN = DNS lookup timed out (when testing against Neon on slow DNS): retry briefly.
      if (attempt >= 3 || !text.includes("EAI_AGAIN")) throw error;
      await sleep(1000);
    }
  }
}
