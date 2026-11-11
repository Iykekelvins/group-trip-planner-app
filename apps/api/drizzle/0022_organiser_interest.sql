CREATE TABLE "organiser_interest" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"trip_kind" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organiser_interest" ADD CONSTRAINT "organiser_interest_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;