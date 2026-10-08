CREATE TYPE "public"."split_type" AS ENUM('equal', 'custom');--> statement-breakpoint
CREATE TABLE "funding_milestones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"label" text NOT NULL,
	"due_on" date NOT NULL,
	"cumulative_bps" integer NOT NULL,
	CONSTRAINT "funding_milestones_bps_range" CHECK ("funding_milestones"."cumulative_bps" > 0 and "funding_milestones"."cumulative_bps" <= 10000)
);
--> statement-breakpoint
CREATE TABLE "trip_custom_shares" (
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	CONSTRAINT "trip_custom_shares_trip_id_user_id_pk" PRIMARY KEY("trip_id","user_id"),
	CONSTRAINT "trip_custom_shares_amount_not_negative" CHECK ("trip_custom_shares"."amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "split_type" "split_type" DEFAULT 'equal' NOT NULL;--> statement-breakpoint
ALTER TABLE "funding_milestones" ADD CONSTRAINT "funding_milestones_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_custom_shares" ADD CONSTRAINT "trip_custom_shares_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_custom_shares" ADD CONSTRAINT "trip_custom_shares_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "funding_milestones_trip_idx" ON "funding_milestones" USING btree ("trip_id");