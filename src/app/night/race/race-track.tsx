"use client";

import { posterUrl } from "@/lib/tmdb-images";
import type { StageMovie } from "../spin/stage";
import type { Move } from "./path";

const PLACE = ["1st", "2nd", "3rd"];
const placeName = (p: number) => PLACE[p] ?? `${p + 1}th`;

/**
 * The lanes: a poster in each, racing left to right to the chequered line. `pos` is
 * each lane's position (0 = start, 1 = the line); `places` shows the result.
 */
export function RaceTrack({
  movies,
  pos,
  moves,
  stepMs,
  places,
  out,
}: {
  movies: StageMovie[];
  /** Null before the start: everyone on the line */
  pos: number[] | null;
  moves: Move[] | null;
  /** How long each move takes */
  stepMs: number;
  /** Each lane's finishing place, once it's over */
  places: number[] | null;
  /** Lanes that are out */
  out: number[];
}) {
  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-surface via-background to-surface px-2 py-1 sm:px-3">
      {/* The finish line */}
      <div
        aria-hidden
        className="absolute inset-y-0 right-2 w-2.5 opacity-80 sm:right-3 sm:w-3"
        style={{
          background: "repeating-conic-gradient(#f4efe4 0 25%, #14121a 0 50%) 0 0 / 10px 10px",
        }}
      />

      {movies.map((m, i) => {
        const p = pos?.[i] ?? 0;
        const move = moves?.[i] ?? null;
        const place = places?.[i] ?? null;
        const isOut = out.includes(i);
        // A heat knocks out one, last place: say so. One big race just shows the places.
        const knockedOut = isOut && out.length === 1;
        return (
          <div
            key={m.movieId}
            className="relative h-14 border-b border-dashed border-border/70 last:border-b-0 sm:h-16"
          >
            <span className="pointer-events-none absolute inset-y-0 left-12 right-8 flex items-center truncate text-xs text-muted/60 sm:left-14">
              {m.title}
            </span>
            <div
              className="absolute top-1/2 flex -translate-y-1/2 items-center transition-[left] ease-linear"
              style={{
                left: `calc(${p} * (100% - 3.5rem))`,
                transitionDuration: `${stepMs}ms`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={posterUrl(m.posterPath, "w92") ?? "/poster-missing.svg"}
                alt={m.title}
                title={m.title}
                className={`aspect-[2/3] h-11 rounded object-cover shadow-md shadow-black transition duration-500 sm:h-13 ${
                  move === "stumble" ? "rotate-[-14deg]" : ""
                } ${isOut ? "opacity-40 grayscale" : ""} ${place === 0 && !isOut ? "ring-2 ring-gold" : ""}`}
              />
              {move && (
                <span
                  aria-hidden
                  className={`absolute text-base ${move === "burst" ? "-left-5" : "-top-2 left-1/2"}`}
                >
                  {move === "burst" ? "💨" : "💫"}
                </span>
              )}
            </div>
            {place !== null && (
              <span
                className={`slam-in absolute left-1 top-1/2 -translate-y-1/2 rounded-full px-2 py-0.5 font-display text-sm tracking-wide ${
                  knockedOut
                    ? "bg-marquee/20 text-marquee"
                    : place === 0
                      ? "bg-gold/20 text-gold"
                      : "bg-surface-2 text-muted"
                }`}
              >
                {knockedOut ? "OUT" : placeName(place)}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
