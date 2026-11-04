-- One pay-by date per trip: trips still being planned keep only their last deadline (when
-- everything was due anyway), renamed to match. Trips already collecting money keep the schedule
-- everyone agreed to: their shares and deadlines are frozen, and spends in the append-only ledger
-- can point at those deadlines, so they can't change.
DELETE FROM "funding_milestones" m
USING "trips" t
WHERE m."trip_id" = t."id"
  AND t."status" = 'planning'
  AND EXISTS (
    SELECT 1 FROM "funding_milestones" later
    WHERE later."trip_id" = m."trip_id" AND later."due_on" > m."due_on"
  );--> statement-breakpoint
UPDATE "funding_milestones" m
SET "label" = 'Pay by'
FROM "trips" t
WHERE m."trip_id" = t."id" AND t."status" = 'planning';
