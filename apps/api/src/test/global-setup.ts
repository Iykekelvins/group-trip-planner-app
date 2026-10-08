import { runMigrations } from "../db/migrations.js";
import { env } from "../env.js";

// Runs once before all test files: brings the Neon test branch up to the latest schema.
export default async function setup() {
  await runMigrations(env.DATABASE_URL);
}
