import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { posterUrl } from "@/lib/tmdb-images";
import { Nav } from "@/components/nav";
import { MovieSearch } from "@/components/movie-search";
import { addMovie } from "./actions";

export default async function MoviesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const membership = await requireMember();
  // ?q= from the home page's search box: start with it searched.
  const q = (await searchParams).q;
  const initialQuery = (Array.isArray(q) ? q[0] : q)?.slice(0, 100) ?? "";
  const library = await db
    .select({
      id: schema.movies.id,
      title: schema.movies.title,
      year: schema.movies.year,
      posterPath: schema.movies.posterPath,
    })
    .from(schema.libraryItems)
    .innerJoin(schema.movies, eq(schema.movies.id, schema.libraryItems.movieId))
    .where(eq(schema.libraryItems.groupId, membership.group.id))
    .orderBy(desc(schema.libraryItems.addedAt));

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-6 sm:space-y-12 sm:px-6 sm:py-10">
        <section>
          <h1 className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
            Find a movie
          </h1>
          <div className="mt-4">
            <MovieSearch
              // Keyed so a new search from the home page restarts it.
              key={initialQuery}
              onPick={addMovie}
              pickLabel="Add to library"
              autoFocus
              initialQuery={initialQuery}
            />
          </div>
        </section>

        <section>
          <h2 className="font-display text-2xl tracking-wide text-gold sm:text-3xl">
            Library ({library.length})
          </h2>
          {library.length === 0 ? (
            <p className="mt-2 text-muted">Nothing yet. Search above and add a movie.</p>
          ) : (
            <div className="mt-4 grid grid-cols-3 gap-4 sm:grid-cols-5 md:grid-cols-6">
              {library.map((m) => (
                <Link key={m.id} href={`/movies/${m.id}`} className="group">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterUrl(m.posterPath, "w342") ?? "/poster-missing.svg"}
                    alt=""
                    className="aspect-[2/3] w-full rounded-lg object-cover transition group-hover:scale-105"
                  />
                  <p className="mt-1 truncate text-sm">{m.title}</p>
                  <p className="text-xs text-muted">{m.year}</p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
