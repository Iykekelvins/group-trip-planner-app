CREATE TYPE "public"."trip_status" AS ENUM('idea', 'voting', 'confirmed', 'funding', 'funded', 'ongoing', 'completed', 'cancelled');--> statement-breakpoint
CREATE TABLE "trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"organiser_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"status" "trip_status" DEFAULT 'idea' NOT NULL,
	"destination" text,
	"rough_dates" text,
	"starts_on" date,
	"ends_on" date,
	"estimated_cost_per_person" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trips_dates_in_order" CHECK ("trips"."ends_on" >= "trips"."starts_on"),
	CONSTRAINT "trips_cost_not_negative" CHECK ("trips"."estimated_cost_per_person" >= 0)
);
--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_organiser_id_users_id_fk" FOREIGN KEY ("organiser_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trips_group_idx" ON "trips" USING btree ("group_id");