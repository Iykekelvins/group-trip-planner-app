-- Hand-edited: payments may already have rows, and a NOT NULL column can't be added to them empty.
-- Add it nullable, backfill existing rows with a unique value (their own id), then require it.
ALTER TABLE "payments" ADD COLUMN "client_key" text;--> statement-breakpoint
UPDATE "payments" SET "client_key" = "id"::text WHERE "client_key" IS NULL;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "client_key" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "payments_user_client_key" ON "payments" USING btree ("user_id","client_key");
