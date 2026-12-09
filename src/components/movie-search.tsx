"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { posterUrl } from "@/lib/tmdb-images";
import { openMovie } from "@/app/movies/actions";

export type SearchResult = {
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  overview: string;
  rating: number;
  /** Our id for it, if it's in the group's library */
  libraryMovieId?: number | null;
};

type PickOutcome = { error?: string } | void;

/** The search to bring back after looking at a movie, per page. */
const SAVED = (path: string) => `movie-search:${path}`;

/**
 * TMDB search-as-you-type. `onPick` may be a server action (bound with the tmdbId)
 * or a plain client callback. Tapping a result's poster or title opens its movie page;
 * the search is kept, so coming back shows the same results.
 */
export function MovieSearch({
  onPick,
  pickLabel = "Add",
  pickingLabel = "Adding…",
  disabled = false,
  placeholder = "Search TMDB… e.g. Heat, Paddington 2",
  autoFocus = false,
  initialQuery = "",
}: {
  onPick: (tmdbId: number, result: SearchResult) => Promise<PickOutcome> | PickOutcome;
  pickLabel?: string;
  pickingLabel?: string;
  disabled?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  /** Start with this already searched (e.g. from the home page's search box) */
  initialQuery?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState(initialQuery);
  // Back from a movie page: bring the search back. After mount, as the server can't know it.
  useEffect(() => {
    const saved = sessionStorage.getItem(SAVED(pathname));
    sessionStorage.removeItem(SAVED(pathname));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring browser-only state
    if (saved && !initialQuery) setQuery(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [picking, setPicking] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const [, start] = useTransition();

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setStatus("loading");
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        setResults((await res.json()).results);
        setStatus("idle");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setStatus("error");
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  // Short queries show nothing (derived here rather than cleared inside the effect).
  const shown = query.trim().length < 2 ? [] : results;

  /** Its movie page (fetched from TMDB first if we've never seen it). */
  function open(r: SearchResult) {
    sessionStorage.setItem(SAVED(pathname), query);
    if (r.libraryMovieId) return router.push(`/movies/${r.libraryMovieId}`);
    setOpening(r.tmdbId);
    start(() => openMovie(r.tmdbId));
  }

  async function pick(r: SearchResult) {
    setPicking(r.tmdbId);
    setError(null);
    try {
      const out = await onPick(r.tmdbId, r);
      if (out && out.error) setError(out.error);
      else setQuery("");
    } finally {
      setPicking(null);
    }
  }

  return (
    <div>
      <input
        autoFocus={autoFocus}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="input w-full text-lg"
      />
      <p className="mt-2 min-h-5 text-sm text-muted">
        {status === "loading" && "Searching…"}
        {status === "error" && "Search failed. Is TMDB_API_KEY set?"}
        {error && <span className="text-marquee">{error}</span>}
      </p>

      <ul className="mt-2 grid gap-3 sm:grid-cols-2">
        {shown.map((r) => (
          <li
            key={r.tmdbId}
            className={`card flex gap-3 p-3 ${opening === r.tmdbId ? "opacity-60" : ""}`}
          >
            <button
              type="button"
              onClick={() => open(r)}
              disabled={opening !== null}
              aria-label={`${r.title}: open its page`}
              className="shrink-0 self-start"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={posterUrl(r.posterPath, "w185") ?? "/poster-missing.svg"}
                alt=""
                className="aspect-[2/3] w-20 rounded object-cover transition hover:opacity-80"
              />
            </button>
            <div className="flex min-w-0 flex-1 flex-col">
              <button
                type="button"
                onClick={() => open(r)}
                disabled={opening !== null}
                className="self-start text-left font-semibold hover:underline"
              >
                {r.title} <span className="font-normal text-muted">{r.year ?? ""}</span>
              </button>
              {opening === r.tmdbId && <p className="text-xs text-gold">Opening…</p>}
              <p className="line-clamp-3 text-xs text-muted">{r.overview}</p>
              <button
                type="button"
                className="btn-primary mt-auto self-start px-3 py-1 text-sm"
                disabled={disabled || picking !== null}
                onClick={() => pick(r)}
              >
                {picking === r.tmdbId ? pickingLabel : pickLabel}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
