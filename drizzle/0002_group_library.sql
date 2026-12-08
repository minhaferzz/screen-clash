CREATE TABLE "library_items" (
	"group_id" integer NOT NULL,
	"movie_id" integer NOT NULL,
	"added_by" integer,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "library_items_group_id_movie_id_pk" PRIMARY KEY("group_id","movie_id")
);
--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_movie_id_movies_id_fk" FOREIGN KEY ("movie_id") REFERENCES "public"."movies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "library_items" ADD CONSTRAINT "library_items_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Keep the old shared library visible: every movie already cached goes into every existing group's library.
INSERT INTO "library_items" ("group_id", "movie_id") SELECT g."id", m."id" FROM "groups" g CROSS JOIN "movies" m ON CONFLICT DO NOTHING;
