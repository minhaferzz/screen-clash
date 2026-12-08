import { NextResponse, type NextRequest } from "next/server";
import { getMembership } from "@/lib/group";
import { searchMovies } from "@/lib/tmdb";

/** Proxies TMDB search so the API key never reaches the browser. Members only. */
export async function GET(req: NextRequest) {
  if (!(await getMembership())) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });

  try {
    const results = await searchMovies(q.slice(0, 100));
    return NextResponse.json({
      results: results.slice(0, 12).map((r) => ({
        tmdbId: r.id,
        title: r.title,
        year: r.release_date ? Number(r.release_date.slice(0, 4)) : null,
        posterPath: r.poster_path,
        overview: r.overview,
        rating: r.vote_average,
      })),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "TMDB search failed" }, { status: 502 });
  }
}
