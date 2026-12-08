import Link from "next/link";
import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { posterUrl } from "@/lib/tmdb-images";
import { Nav } from "@/components/nav";
import { MovieSearch } from "./movie-search";

export default async function MoviesPage() {
  const membership = await requireMember();
  const library = await db.query.movies.findMany({
    columns: { id: true, title: true, year: true, posterPath: true },
    orderBy: desc(schema.movies.cachedAt),
  });

  return (
    <>
      <Nav membership={membership} />
      <main className="mx-auto w-full max-w-5xl space-y-12 px-6 py-10">
        <section>
          <h1 className="font-display text-5xl tracking-wide">Find a movie</h1>
          <div className="mt-4">
            <MovieSearch />
          </div>
        </section>

        <section>
          <h2 className="font-display text-3xl tracking-wide text-gold">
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
