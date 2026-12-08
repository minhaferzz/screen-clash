import "server-only";

/**
 * Thin TMDB client. TMDB_API_KEY may be either the v3 "API Key" or the
 * v4 "API Read Access Token" (a long JWT) — both work.
 */
const API = "https://api.themoviedb.org/3";

function authed(path: string, params: Record<string, string> = {}) {
  const key = process.env.TMDB_API_KEY;
  if (!key) throw new Error("TMDB_API_KEY is not set");
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const init: RequestInit = { headers: { accept: "application/json" } };
  if (key.startsWith("eyJ")) {
    (init.headers as Record<string, string>).authorization = `Bearer ${key}`;
  } else {
    url.searchParams.set("api_key", key);
  }
  return { url, init };
}

async function tmdb<T>(path: string, params?: Record<string, string>): Promise<T> {
  const { url, init } = authed(path, params);
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`TMDB ${res.status} on ${path}`);
  return res.json() as Promise<T>;
}

export type TmdbSearchResult = {
  id: number;
  title: string;
  release_date?: string;
  poster_path: string | null;
  overview: string;
  vote_average: number;
};

export async function searchMovies(query: string) {
  const data = await tmdb<{ results: TmdbSearchResult[] }>("/search/movie", {
    query,
    include_adult: "false",
    language: "en-US",
    page: "1",
  });
  return data.results;
}

export type TmdbMovieDetails = {
  id: number;
  title: string;
  original_title: string;
  release_date: string;
  overview: string;
  tagline: string | null;
  poster_path: string | null;
  backdrop_path: string | null;
  runtime: number | null;
  genres: { id: number; name: string }[];
  vote_average: number;
  credits: {
    cast: {
      id: number;
      name: string;
      gender: number;
      profile_path: string | null;
      character: string;
      order: number;
    }[];
    crew: {
      id: number;
      name: string;
      gender: number;
      profile_path: string | null;
      job: string;
    }[];
  };
  videos: {
    results: { key: string; site: string; type: string; official: boolean }[];
  };
};

export function getMovieDetails(tmdbId: number) {
  return tmdb<TmdbMovieDetails>(`/movie/${tmdbId}`, {
    append_to_response: "credits,videos",
    language: "en-US",
  });
}
