"use client";

import { posterUrl } from "@/lib/tmdb-images";
import type { StageMovie } from "../spin/stage";

/** Where poster i of n sits on the ring, as percentages of the square. */
function spot(i: number, n: number) {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  return { left: 50 + Math.cos(a) * 37, top: 50 + Math.sin(a) * 37 };
}

/**
 * The nominees sat in a circle with a lit bomb on whoever's holding it. `boom` is the
 * poster it just blew up on.
 */
export function PotatoRing({
  movies,
  at,
  hopMs,
  boom,
  center,
}: {
  movies: StageMovie[];
  /** Index of the poster holding the bomb; null when there's no bomb on the ring */
  at: number | null;
  /** How long the bomb takes to get to its next poster */
  hopMs: number;
  /** Index of the poster that just blew up */
  boom: number | null;
  center: React.ReactNode;
}) {
  const n = movies.length;
  const width = Math.min(22, 170 / Math.max(n, 1));
  const bomb = at !== null ? spot(at, n) : null;

  return (
    <div className="relative mx-auto mt-8 aspect-square w-full max-w-[34rem] sm:mt-10">
      <div className="absolute inset-[14%] rounded-full border border-dashed border-gold/20" />
      <div className="absolute inset-0 flex items-center justify-center p-[30%] text-center">
        {center}
      </div>

      {movies.map((m, i) => {
        const p = spot(i, n);
        const holding = at === i;
        const exploding = boom === i;
        return (
          <div
            key={m.movieId}
            className="absolute -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${p.left}%`, top: `${p.top}%`, width: `${width}%` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(m.posterPath, "w185") ?? "/poster-missing.svg"}
              alt={m.title}
              title={m.title}
              className={`aspect-[2/3] w-full rounded-md object-cover shadow-lg shadow-black transition duration-200 ${
                holding ? "scale-110 ring-2 ring-[#ff8a3d]" : ""
              } ${exploding ? "potato-boom" : ""}`}
            />
          </div>
        );
      })}

      {bomb && (
        <div
          aria-hidden
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[85%] transition-[left,top] ease-out"
          style={{
            left: `${bomb.left}%`,
            top: `${bomb.top}%`,
            transitionDuration: `${hopMs}ms`,
          }}
        >
          <Bomb />
        </div>
      )}
    </div>
  );
}

/** A cartoon bomb with a sparking fuse. */
function Bomb() {
  return (
    <div className="relative h-9 w-9 sm:h-11 sm:w-11">
      <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#4a4458] via-[#1b1824] to-black shadow-[0_0_18px_rgba(255,138,61,0.55)]" />
      <div className="absolute left-[22%] top-[18%] h-[22%] w-[22%] rounded-full bg-white/30 blur-[1px]" />
      <div className="absolute -top-[18%] left-[58%] h-[30%] w-[14%] rotate-[30deg] rounded-sm bg-[#8a7a5c]" />
      <span className="absolute -top-[42%] left-[78%] h-2.5 w-2.5">
        <span className="absolute inset-0 animate-ping rounded-full bg-[#ffd36b]" />
        <span className="absolute inset-0 rounded-full bg-[#ff8a3d]" />
      </span>
    </div>
  );
}
