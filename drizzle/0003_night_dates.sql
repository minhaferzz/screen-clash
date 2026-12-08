-- Movie nights are named by their date now, not a calendar month.
-- Keep every watched night dated: fall back to the month it belonged to.
UPDATE "cycles" SET "watch_date" = "month" WHERE "watch_date" IS NULL AND "status" = 'watched';--> statement-breakpoint
ALTER TABLE "cycles" DROP CONSTRAINT "cycles_groupId_month_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "cycles_one_open_per_group" ON "cycles" USING btree ("group_id") WHERE "cycles"."status" <> 'watched';--> statement-breakpoint
ALTER TABLE "cycles" DROP COLUMN "month";
