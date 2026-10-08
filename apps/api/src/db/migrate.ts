// Applies any SQL migrations in ./drizzle that the database hasn't run yet.
// Runs in the Render build: drizzle-kit's own migrate command can fail silently in CI.
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { env } from "../env.js";
import { createDb } from "./client.js";

// apps/api/drizzle, resolved from this file so it works from any folder.
const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

const db = createDb(env.DATABASE_URL);
try {
  await migrate(db, { migrationsFolder });
  console.log("Migrations applied");
} finally {
  await db.$client.end();
}
