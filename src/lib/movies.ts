import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { getMovieDetails } from "./tmdb";

/** How many billed cast members to keep per movie (enough for awards nominees). */
const CAST_LIMIT = 20;
/** Re-fetch from TMDB if our copy is older than this. */
const STALE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Ensure a TMDB movie (with cast, director, trailer) is stored locally and return its local id.
 * Everything else in the app works off this cache.
 */
export async function cacheMovie(tmdbId: number, { force = false } = {}): Promise<number> {
  const existing = await db.query.movies.findFirst({ where: eq(schema.movies.tmdbId, tmdbId) });
  if (existing && !force && Date.now() - existing.cachedAt.getTime() < STALE_MS) {
    return existing.id;
  }

  const d = await getMovieDetails(tmdbId);
  const trailer =
    d.videos.results.find((v) => v.site === "YouTube" && v.type === "Trailer" && v.official) ??
    d.videos.results.find((v) => v.site === "YouTube" && v.type === "Trailer");

  const movieValues = {
    tmdbId: d.id,
    title: d.title,
    originalTitle: d.original_title,
    releaseDate: d.release_date || null,
    year: d.release_date ? Number(d.release_date.slice(0, 4)) : null,
    overview: d.overview,
    tagline: d.tagline || null,
    posterPath: d.poster_path,
    backdropPath: d.backdrop_path,
    runtime: d.runtime,
    genres: d.genres.map((g) => g.name),
    tmdbRating: d.vote_average,
    trailerKey: trailer?.key ?? null,
    raw: d,
    cachedAt: new Date(),
  };

  const cast = d.credits.cast.slice(0, CAST_LIMIT);
  const directors = d.credits.crew.filter((c) => c.job === "Director");

  return db.transaction(async (tx) => {
    const [movie] = await tx
      .insert(schema.movies)
      .values(movieValues)
      .onConflictDoUpdate({ target: schema.movies.tmdbId, set: movieValues })
      .returning({ id: schema.movies.id });

    const allPeople = [...cast, ...directors];
    const uniquePeople = [...new Map(allPeople.map((p) => [p.id, p])).values()];
    const personIds = new Map<number, number>();
    if (uniquePeople.length) {
      const rows = await tx
        .insert(schema.people)
        .values(
          uniquePeople.map((p) => ({
            tmdbId: p.id,
            name: p.name,
            gender: p.gender,
            profilePath: p.profile_path,
          })),
        )
        .onConflictDoUpdate({
          target: schema.people.tmdbId,
          set: {
            name: sql`excluded.name`,
            gender: sql`excluded.gender`,
            profilePath: sql`excluded.profile_path`,
          },
        })
        .returning({ id: schema.people.id, tmdbId: schema.people.tmdbId });
      for (const r of rows) personIds.set(r.tmdbId, r.id);
    }

    await tx.delete(schema.movieCredits).where(eq(schema.movieCredits.movieId, movie.id));
    const credits = [
      ...cast.map((c) => ({
        movieId: movie.id,
        personId: personIds.get(c.id)!,
        role: "cast" as const,
        character: c.character || null,
        order: c.order,
      })),
      ...directors.map((c, i) => ({
        movieId: movie.id,
        personId: personIds.get(c.id)!,
        role: "director" as const,
        character: null,
        order: i,
      })),
    ];
    if (credits.length) {
      await tx.insert(schema.movieCredits).values(credits).onConflictDoNothing();
    }
    return movie.id;
  });
}
