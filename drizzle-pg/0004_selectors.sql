-- Rounds can be decided by different selectors, not just the wheel: "spinning" becomes
-- "choosing", and each round records its selector. Renaming the enum value keeps every
-- existing row (and the one-open-round index) as it is.
ALTER TYPE "public"."cycle_status" RENAME VALUE 'spinning' TO 'choosing';--> statement-breakpoint
ALTER TABLE "cycles" ADD COLUMN "selector" text;--> statement-breakpoint
-- Every round so far that used the wheel.
UPDATE "cycles" SET "selector" = 'wheel'
WHERE "status" = 'choosing'
   OR "id" IN (SELECT "cycle_id" FROM "spins" WHERE NOT "undone");
