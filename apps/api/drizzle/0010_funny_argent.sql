CREATE TYPE "public"."budget_category" AS ENUM('transport', 'accommodation', 'activities', 'food', 'other');--> statement-breakpoint
CREATE TABLE "trip_budget_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"category" "budget_category" NOT NULL,
	"label" text NOT NULL,
	"amount" bigint NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_budget_items_amount_positive" CHECK ("trip_budget_items"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "trip_budget_items" ADD CONSTRAINT "trip_budget_items_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_budget_items" ADD CONSTRAINT "trip_budget_items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trip_budget_items_trip_idx" ON "trip_budget_items" USING btree ("trip_id");