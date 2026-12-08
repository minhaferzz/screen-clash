"use client";

import { useEffect, useState, useTransition } from "react";
import { posterUrl } from "@/lib/tmdb-images";
import { addMovie } from "./actions";

type Result = {
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  overview: string;
  rating: number;
};

export function MovieSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [adding, setAdding] = useState<number | null>(null);
  const [, startTransition] = useTransition();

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

  return (
    <div>
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search TMDB… e.g. Heat, Paddington 2"
        className="input w-full text-lg"
      />
      <p className="mt-2 h-5 text-sm text-muted">
        {status === "loading" && "Searching…"}
        {status === "error" && "Search failed. Is TMDB_API_KEY set?"}
      </p>

      <ul className="mt-2 grid gap-3 sm:grid-cols-2">
        {shown.map((r) => (
          <li key={r.tmdbId} className="card flex gap-3 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(r.posterPath, "w185") ?? "/poster-missing.svg"}
              alt=""
              className="aspect-[2/3] w-20 shrink-0 rounded object-cover"
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="font-semibold">
                {r.title} <span className="font-normal text-muted">{r.year ?? ""}</span>
              </p>
              <p className="line-clamp-3 text-xs text-muted">{r.overview}</p>
              <button
                className="btn-primary mt-auto self-start px-3 py-1 text-sm"
                disabled={adding !== null}
                onClick={() => {
                  setAdding(r.tmdbId);
                  startTransition(() => addMovie(r.tmdbId));
                }}
              >
                {adding === r.tmdbId ? "Adding…" : "Add to library"}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
