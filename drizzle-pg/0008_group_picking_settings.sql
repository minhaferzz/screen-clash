ALTER TABLE "groups" ADD COLUMN "default_family" text;--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "surprise_excluded" text[] DEFAULT '{}' NOT NULL;