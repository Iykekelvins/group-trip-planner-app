import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// Column names are spelled out in snake_case so the SQL in migrations reads like normal Postgres.
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").unique(),
    phone: text("phone").unique(),
    avatarUrl: text("avatar_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // Login is by email or phone, so every user needs at least one. The database enforces it,
  // not just the API, so no code path can create a user nobody can log in as.
  (t) => [check("users_email_or_phone", sql`${t.email} is not null or ${t.phone} is not null`)],
);
