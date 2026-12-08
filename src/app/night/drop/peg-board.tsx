"use client";

import { posterUrl } from "@/lib/tmdb-images";
import type { StageMovie } from "../spin/stage";
import { PEG_ROWS } from "./path";

/** Vertical layout, in % of the board's height. */
const TOP = 4;
const PEG_SPAN = 46;
const SLOTS_TOP = 54;
const rowY = (row: number) => TOP + ((row + 1) * PEG_SPAN) / (PEG_ROWS + 1);

/**
 * A tall board of pegs with a slot per movie along the bottom. The token bounces down
 * (`x` in slot widths, `row` 0…PEG_ROWS where PEG_ROWS is in the slot) and the slot it
 * lands in is out.
 */
export function PegBoard({
  movies,
  token,
  stepMs,
  out,
}: {
  movies: StageMovie[];
  /** Where the token is; null when there's none on the board */
  token: { x: number; row: number } | null;
  /** How long each bounce takes */
  stepMs: number;
  /** Index of the slot the token just landed in */
  out: number | null;
}) {
  const n = Math.max(movies.length, 1);
  const xPct = (x: number) => (x / n) * 100;
  const tokenY = token ? (token.row >= PEG_ROWS ? SLOTS_TOP + 6 : rowY(token.row) - 3.6) : 0;

  return (
    <div className="relative mx-auto aspect-[6/5] w-full max-w-lg overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-surface to-background">
      {/* Pegs: rows alternate between slot centres and slot edges, where the token bounces. */}
      {Array.from({ length: PEG_ROWS }, (_, row) =>
        Array.from({ length: row % 2 === 0 ? n : n - 1 }, (_, k) => {
          const x = row % 2 === 0 ? k + 0.5 : k + 1;
          return (
            <span
              key={`${row}-${k}`}
              aria-hidden
              className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold/70 shadow-[0_0_6px_rgba(245,196,81,0.6)]"
              style={{ left: `${xPct(x)}%`, top: `${rowY(row)}%` }}
            />
          );
        }),
      )}

      {/* Slots */}
      <div className="absolute inset-x-0 bottom-0 flex" style={{ top: `${SLOTS_TOP}%` }}>
        {movies.map((m, i) => (
          <div
            key={m.movieId}
            className="flex min-w-0 flex-1 flex-col items-center justify-end border-l border-gold/25 px-[3%] pb-2 first:border-l-0"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(m.posterPath, "w185") ?? "/poster-missing.svg"}
              alt={m.title}
              title={m.title}
              className={`aspect-[2/3] w-full max-w-24 rounded object-cover shadow-md shadow-black ${
                out === i ? "slot-out" : ""
              }`}
            />
          </div>
        ))}
      </div>

      {token && (
        <span
          aria-hidden
          className="absolute z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-[#fff2c4] via-gold to-[#b8862b] shadow-[0_0_14px_rgba(245,196,81,0.9)] transition-[left,top] ease-[cubic-bezier(0.5,0,0.6,1.4)] sm:h-6 sm:w-6"
          style={{
            left: `${xPct(token.x)}%`,
            top: `${tokenY}%`,
            transitionDuration: `${stepMs}ms`,
          }}
        />
      )}
    </div>
  );
}
