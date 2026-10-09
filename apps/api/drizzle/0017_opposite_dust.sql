ALTER TABLE "ledger_entries" DROP CONSTRAINT "ledger_entries_sign";--> statement-breakpoint
-- Hand-edited: drizzle-kit generated "convert the column to text, drop and recreate the enum, convert
-- back", which rewrites the whole table to rename one label. Postgres renames an enum value in place.
ALTER TYPE "public"."ledger_entry_kind" RENAME VALUE 'handover' TO 'spend';--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD COLUMN "milestone_id" uuid;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD COLUMN "recorded_by" uuid;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_milestone_id_funding_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."funding_milestones"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_spend_details" CHECK ("ledger_entries"."kind" <> 'spend' or ("ledger_entries"."description" is not null and "ledger_entries"."recorded_by" is not null));--> statement-breakpoint
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_sign" CHECK (("ledger_entries"."kind" = 'contribution' and "ledger_entries"."amount" > 0)
       or ("ledger_entries"."kind" in ('processing_fee', 'spend', 'refund') and "ledger_entries"."amount" < 0)
       or ("ledger_entries"."kind" = 'adjustment' and "ledger_entries"."amount" <> 0));