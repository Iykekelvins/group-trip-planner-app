// Runs in the Render build: drizzle-kit's own migrate command can fail silently in CI.
import { env } from "../env.js";
import { runMigrations } from "./migrations.js";

await runMigrations(env.DATABASE_URL);
console.log("Migrations applied");
