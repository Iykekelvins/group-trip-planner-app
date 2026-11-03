ALTER TABLE "trips" DROP CONSTRAINT "trips_cost_not_negative";--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "status" SET DEFAULT 'planning'::text;--> statement-breakpoint
-- Ideas and confirmed trips are both just "planning" now: the group agrees in their chat first.
UPDATE "trips" SET "status" = 'planning' WHERE "status" IN ('idea', 'confirmed');--> statement-breakpoint
DROP TYPE "public"."trip_status";--> statement-breakpoint
CREATE TYPE "public"."trip_status" AS ENUM('planning', 'funding', 'funded', 'ongoing', 'completed', 'cancelled');--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "status" SET DEFAULT 'planning'::"public"."trip_status";--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "status" SET DATA TYPE "public"."trip_status" USING "status"::"public"."trip_status";--> statement-breakpoint
ALTER TABLE "trips" DROP COLUMN "rough_dates";--> statement-breakpoint
ALTER TABLE "trips" DROP COLUMN "estimated_cost_per_person";--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_dates_both_or_neither" CHECK (("trips"."starts_on" is null) = ("trips"."ends_on" is null));