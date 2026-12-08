"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { posterUrl } from "@/lib/tmdb-images";
import type { SearchResult } from "@/components/movie-search";
import { openMovie } from "./movies/actions";

const SHOWN = 6;

/**
 * The home page's movie search, with results in a panel as you type. Pick one to open its
 * page (movies already in the library are marked); Enter with nothing picked, or "See all
 * results", goes to the Movies page with the search already run (it reads ?q=).
 * Arrow keys move through the panel; Escape or clicking away closes it.
 */
export function HomeSearch() {
  const router = useRouter();
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  /** The search `results` are for (they stay up while the next one loads). */
  const [resultsFor, setResultsFor] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [open, setOpen] = useState(false);
  /** Highlighted row: 0…n-1 are results, n is "See all results"; -1 is none. */
  const [active, setActive] = useState(-1);
  const [opening, setOpening] = useState<number | null>(null);
  const [, start] = useTransition();

  const q = query.trim();
  const ready = q.length >= 2;
  const shown = ready ? results.slice(0, SHOWN) : [];

  // Search as you type, a beat after the last key.
  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setStatus("loading");
      try {
        const res = await fetch(`/api/tmdb/search?q=${encodeURIComponent(q)}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        setResults((await res.json()).results);
        setResultsFor(q);
        setStatus("idle");
        setActive(-1);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setStatus("error");
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, ready]);

  // Close when you click or tap anywhere else.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const seeAll = () => router.push(`/movies?q=${encodeURIComponent(q)}`);
  function choose(r: SearchResult) {
    if (r.libraryMovieId) return router.push(`/movies/${r.libraryMovieId}`);
    setOpening(r.tmdbId);
    start(() => openMovie(r.tmdbId));
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const last = shown.length; // the "See all results" row
    if (e.key === "ArrowDown" && ready) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a >= last ? 0 : a + 1));
    } else if (e.key === "ArrowUp" && ready) {
      e.preventDefault();
      setActive((a) => (a <= 0 ? last : a - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
      setActive(-1);
    } else if (e.key === "Enter" && ready) {
      e.preventDefault();
      if (open && active >= 0 && active < last) choose(shown[active]);
      else seeAll();
    }
  }

  const panel = open && ready;
  const optionId = (i: number) => `${listId}-${i}`;
  return (
    <div ref={box} className="relative w-full sm:w-80">
      <SearchIcon />
      <input
        type="search"
        role="combobox"
        aria-label="Search movies"
        aria-expanded={panel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={panel && active >= 0 ? optionId(active) : undefined}
        value={query}
        placeholder="Search movies…"
        autoComplete="off"
        className="input w-full pl-9"
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />

      {panel && (
        <div className="card absolute inset-x-0 top-full z-30 mt-2 overflow-hidden shadow-2xl shadow-black/60 sm:left-auto sm:w-[26rem]">
          {status === "error" ? (
            <p className="px-4 py-3 text-sm text-muted">Search isn&apos;t working right now.</p>
          ) : shown.length === 0 ? (
            <p className="px-4 py-3 text-sm text-muted">
              {resultsFor === q ? "No movies found." : "Searching…"}
            </p>
          ) : null}
          <ul id={listId} role="listbox" aria-label="Movies">
            {shown.map((r, i) => (
              <li
                key={r.tmdbId}
                id={optionId(i)}
                role="option"
                aria-selected={active === i}
                className={`flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors ${
                  active === i ? "bg-surface-2" : "hover:bg-surface-2/60"
                } ${opening === r.tmdbId ? "opacity-60" : ""}`}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(r)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={posterUrl(r.posterPath, "w92") ?? "/poster-missing.svg"}
                  alt=""
                  className="aspect-[2/3] w-9 shrink-0 rounded object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {r.title} {r.year && <span className="text-muted">{r.year}</span>}
                  </p>
                  {(r.libraryMovieId || opening === r.tmdbId) && (
                    <p className="text-xs text-gold">
                      {opening === r.tmdbId ? "Opening…" : "In the library"}
                    </p>
                  )}
                </div>
              </li>
            ))}
            {shown.length > 0 && (
              <li
                id={optionId(shown.length)}
                role="option"
                aria-selected={active === shown.length}
                className={`cursor-pointer border-t border-border px-4 py-2.5 text-sm text-muted transition-colors ${
                  active === shown.length ? "bg-surface-2 text-foreground" : "hover:text-foreground"
                }`}
                onMouseEnter={() => setActive(shown.length)}
                onClick={seeAll}
              >
                See all results for “{q}” →
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}
