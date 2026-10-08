import { defineConfig } from "drizzle-kit";

// Only used by `drizzle-kit generate`, which writes SQL migration files from schema.ts.
// Applying them is done by src/db/migrate.ts.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
