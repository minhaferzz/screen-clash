CREATE TABLE "doors" (
	"cycle_id" integer NOT NULL,
	"number" integer NOT NULL,
	"movie_id" integer NOT NULL,
	"opened_by" integer,
	"opened_at" timestamp with time zone,
	CONSTRAINT "doors_cycle_id_number_pk" PRIMARY KEY("cycle_id","number")
);
--> statement-breakpoint
ALTER TABLE "cycles" ADD COLUMN "selector_mode" text;--> statement-breakpoint
ALTER TABLE "doors" ADD CONSTRAINT "doors_cycle_id_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."cycles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doors" ADD CONSTRAINT "doors_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "doors" ADD CONSTRAINT "doors_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;