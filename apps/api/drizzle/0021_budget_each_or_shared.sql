CREATE TYPE "public"."budget_per" AS ENUM('person', 'group');--> statement-breakpoint
-- Every line so far was a whole-group cost, so existing lines become "group": nothing changes for them.
-- The default only fills in those rows; the app always says which kind a new line is.
ALTER TABLE "trip_budget_items" ADD COLUMN "per" "budget_per" DEFAULT 'group' NOT NULL;--> statement-breakpoint
ALTER TABLE "trip_budget_items" ALTER COLUMN "per" DROP DEFAULT;
