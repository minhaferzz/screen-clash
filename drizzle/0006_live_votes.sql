CREATE TABLE "matchup_votes" (
	"matchup_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"movie_id" integer NOT NULL,
	"voted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "matchup_votes_matchup_id_user_id_pk" PRIMARY KEY("matchup_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "cycles" ADD COLUMN "live_votes" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "matchups" ADD COLUMN "votes_shown" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "matchup_votes" ADD CONSTRAINT "matchup_votes_matchup_id_matchups_id_fk" FOREIGN KEY ("matchup_id") REFERENCES "public"."matchups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matchup_votes" ADD CONSTRAINT "matchup_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matchup_votes" ADD CONSTRAINT "matchup_votes_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE no action ON UPDATE no action;