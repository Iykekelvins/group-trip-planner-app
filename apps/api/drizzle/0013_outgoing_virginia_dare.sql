CREATE TYPE "public"."ledger_entry_kind" AS ENUM('contribution', 'processing_fee', 'handover', 'refund', 'adjustment');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pending', 'succeeded', 'failed', 'expired');--> statement-breakpoint
CREATE TABLE "ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"user_id" uuid,
	"kind" "ledger_entry_kind" NOT NULL,
	"amount" bigint NOT NULL,
	"payment_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ledger_entries_sign" CHECK (("ledger_entries"."kind" = 'contribution' and "ledger_entries"."amount" > 0)
       or ("ledger_entries"."kind" in ('processing_fee', 'handover', 'refund') and "ledger_entries"."amount" < 0)
       or ("ledger_entries"."kind" = 'adjustment' and "ledger_entries"."amount" <> 0)),
	CONSTRAINT "ledger_entries_member" CHECK ("ledger_entries"."kind" not in ('contribution', 'refund') or "ledger_entries"."user_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "payment_status" DEFAULT 'pending' NOT NULL,
	"amount_requested" bigint NOT NULL,
	"amount_paid" bigint,
	"fee" bigint,
	"currency" text DEFAULT 'NGN' NOT NULL,
	"provider" text NOT NULL,
	"provider_checkout_id" text,
	"provider_payment_id" text,
	"checkout_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "payments_provider_checkout_id_unique" UNIQUE("provider_checkout_id"),
	CONSTRAINT "payments_provider_payment_id_unique" UNIQUE("provider_payment_id"),
	CONSTRAINT "payments_amount_requested_positive" CHECK ("payments"."amount_requested" > 0),
	CONSTRAINT "payments_amount_paid_not_negative" CHECK ("payments"."amount_paid" >= 0),
	CONSTRAINT "payments_fee_not_negative" CHECK ("payments"."fee" >= 0)
);
--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ledger_entries_trip_idx" ON "ledger_entries" USING btree ("trip_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_entries_one_per_payment_kind" ON "ledger_entries" USING btree ("payment_id","kind") WHERE "ledger_entries"."payment_id" is not null;--> statement-breakpoint
CREATE INDEX "payments_trip_idx" ON "payments" USING btree ("trip_id");