import { NextResponse, type NextRequest } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/auth";
import { getMembership } from "@/lib/group";
import { searchMovies } from "@/lib/tmdb";

/** Proxies TMDB search so the API key never reaches the browser. Members only. */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  const membership = user ? await getMembership() : null;
  if (!membership) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });

  try {
    const results = (await searchMovies(q.slice(0, 100))).slice(0, 12);
    const owned = await libraryIds(
      membership.group.id,
      results.map((r) => r.id),
    );
    return NextResponse.json({
      results: results.map((r) => ({
        tmdbId: r.id,
        title: r.title,
        year: r.release_date ? Number(r.release_date.slice(0, 4)) : null,
        posterPath: r.poster_path,
        overview: r.overview,
        rating: r.vote_average,
        /** Our id for it, if it's in the group's library */
        libraryMovieId: owned.get(r.id) ?? null,
      })),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "TMDB search failed" }, { status: 502 });
  }
}

/** tmdbId → our movie id, for those of `tmdbIds` in the group's library. */
async function libraryIds(groupId: number, tmdbIds: number[]) {
  if (!tmdbIds.length) return new Map<number, number>();
  const rows = await db
    .select({ tmdbId: schema.movies.tmdbId, id: schema.movies.id })
    .from(schema.libraryItems)
    .innerJoin(schema.movies, eq(schema.movies.id, schema.libraryItems.movieId))
    .where(and(eq(schema.libraryItems.groupId, groupId), inArray(schema.movies.tmdbId, tmdbIds)));
  return new Map(rows.map((r) => [r.tmdbId, r.id]));
}
