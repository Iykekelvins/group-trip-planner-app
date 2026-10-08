import { setTimeout as sleep } from "node:timers/promises";
import { runMigrations } from "../db/migrations.js";
import { env } from "../env.js";

// EAI_AGAIN = "DNS lookup timed out, try again". The first lookup of Neon's hostname sometimes
// times out on slow local DNS; a retry hits the OS cache and succeeds.
const isTransientDns = (error: unknown) =>
  error instanceof Error && JSON.stringify(error, Object.getOwnPropertyNames(error)).includes("EAI_AGAIN");

// Runs once before all test files: brings the Neon test branch up to the latest schema.
export default async function setup() {
  for (let attempt = 1; ; attempt++) {
    try {
      await runMigrations(env.DATABASE_URL);
      return;
    } catch (error) {
      if (attempt >= 3 || !isTransientDns(error)) throw error;
      await sleep(1000);
    }
  }
}
