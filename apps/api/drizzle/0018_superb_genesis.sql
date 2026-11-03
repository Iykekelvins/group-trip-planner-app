DROP TABLE "trip_options" CASCADE;--> statement-breakpoint
DROP TABLE "trip_votes" CASCADE;--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "status" SET DEFAULT 'idea'::text;--> statement-breakpoint
-- Voting is gone: a trip that was being voted on goes back to being an idea, ready to confirm.
UPDATE "trips" SET "status" = 'idea' WHERE "status" = 'voting';--> statement-breakpoint
DROP TYPE "public"."trip_status";--> statement-breakpoint
CREATE TYPE "public"."trip_status" AS ENUM('idea', 'confirmed', 'funding', 'funded', 'ongoing', 'completed', 'cancelled');--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "status" SET DEFAULT 'idea'::"public"."trip_status";--> statement-breakpoint
ALTER TABLE "trips" ALTER COLUMN "status" SET DATA TYPE "public"."trip_status" USING "status"::"public"."trip_status";--> statement-breakpoint
DROP TYPE "public"."trip_option_kind";