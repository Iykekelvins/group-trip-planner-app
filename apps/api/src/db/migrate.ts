// Applies any SQL migrations in ./drizzle that the database hasn't run yet.
// Runs in the Render build: drizzle-kit's own migrate command can fail silently in CI.
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { env } from "../env.js";
import { createDb } from "./client.js";

const db = createDb(env.DATABASE_URL);
try {
  await migrate(db, { migrationsFolder: "drizzle" });
  console.log("Migrations applied");
} finally {
  await db.$client.end();
}
