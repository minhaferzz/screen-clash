CREATE TABLE "award_nominations" (
	"nominee_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "award_nominations_nominee_id_user_id_pk" PRIMARY KEY("nominee_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "award_nominees" DROP CONSTRAINT "award_nominees_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "award_categories" ADD COLUMN "pool" text DEFAULT 'writein' NOT NULL;--> statement-breakpoint
ALTER TABLE "award_events" ADD COLUMN "number" integer NOT NULL;--> statement-breakpoint
ALTER TABLE "award_events" ADD COLUMN "name" text NOT NULL;--> statement-breakpoint
ALTER TABLE "award_events" ADD COLUMN "period_start" date NOT NULL;--> statement-breakpoint
ALTER TABLE "award_events" ADD COLUMN "period_end" date NOT NULL;--> statement-breakpoint
ALTER TABLE "award_events" ADD COLUMN "reveal_step" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "award_nominees" ADD COLUMN "key" text NOT NULL;--> statement-breakpoint
ALTER TABLE "award_nominees" ADD COLUMN "on_ballot" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "award_nominees" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD CONSTRAINT "award_nominations_nominee_id_award_nominees_id_fk" FOREIGN KEY ("nominee_id") REFERENCES "public"."award_nominees"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD CONSTRAINT "award_nominations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_nominees" ADD CONSTRAINT "award_nominees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "award_events_one_open_per_group" ON "award_events" USING btree ("group_id") WHERE "award_events"."status" <> 'revealed';--> statement-breakpoint
ALTER TABLE "award_events" ADD CONSTRAINT "award_events_groupId_number_unique" UNIQUE("group_id","number");--> statement-breakpoint
ALTER TABLE "award_nominees" ADD CONSTRAINT "award_nominees_categoryId_key_unique" UNIQUE("category_id","key");--> statement-breakpoint
ALTER TABLE "award_events" DROP CONSTRAINT "award_events_groupId_year_unique";--> statement-breakpoint
ALTER TABLE "award_categories" DROP COLUMN "gender_filter";--> statement-breakpoint
ALTER TABLE "award_events" DROP COLUMN "year";
