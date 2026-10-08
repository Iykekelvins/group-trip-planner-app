import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb } from "./client.js";

// apps/api/drizzle, resolved from this file so it works from any folder.
const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

// Applies any SQL migrations the database hasn't run yet. Safe to run repeatedly.
export async function runMigrations(databaseUrl: string): Promise<void> {
  const db = createDb(databaseUrl);
  try {
    await migrate(db, { migrationsFolder });
  } finally {
    await db.$client.end();
  }
}
