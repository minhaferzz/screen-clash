"use client";

import { posterUrl } from "@/lib/tmdb-images";
import type { StageMovie } from "../spin/stage";

export type DoorLook = "closed" | "open" | "out" | "winner";

/**
 * A numbered door with a movie behind it. It swings open on its hinge to show the poster:
 * greyed out if that movie is out, ringed in gold if it's the pick.
 */
export function Door({
  number,
  movie,
  look,
  openedBy,
  delayMs = 0,
  disabled,
  onOpen,
}: {
  number: number;
  /** Unknown while the door is closed */
  movie: StageMovie | null;
  look: DoorLook;
  openedBy: string | null;
  /** Stagger for doors opening together */
  delayMs?: number;
  disabled: boolean;
  onOpen: () => void;
}) {
  const open = look !== "closed";
  return (
    <div className="flex min-w-0 flex-col items-center">
      <button
        type="button"
        disabled={disabled || open}
        onClick={onOpen}
        aria-label={open ? `Door ${number}: ${movie?.title ?? "open"}` : `Open door ${number}`}
        className="group relative aspect-[2/3] w-full [perspective:900px] disabled:cursor-default"
      >
        {/* Behind the door */}
        <div
          className={`absolute inset-0 overflow-hidden rounded-lg bg-black shadow-inner ${
            look === "winner" ? "ring-4 ring-gold shadow-[0_0_40px_rgba(245,196,81,0.5)]" : ""
          }`}
        >
          {movie && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={posterUrl(movie.posterPath, "w342") ?? "/poster-missing.svg"}
              alt=""
              className={`h-full w-full object-cover transition duration-700 ${
                look === "out" ? "opacity-40 grayscale" : ""
              }`}
              style={{ transitionDelay: `${delayMs + 500}ms` }}
            />
          )}
          {look === "out" && (
            <span
              className="slam-in absolute inset-x-[8%] top-[40%] -rotate-12 rounded border-[3px] border-marquee bg-black/60 py-0.5 text-center font-display text-2xl tracking-widest text-marquee sm:text-3xl"
              style={{ animationDelay: `${delayMs + 700}ms` }}
            >
              OUT
            </span>
          )}
        </div>

        {/* The door itself, hinged on the left */}
        <div
          className={`absolute inset-0 origin-left rounded-lg border-4 border-[#6b4a1f] bg-gradient-to-br from-[#7a1f2b] via-[#5c1520] to-[#3d0d15] shadow-xl transition-transform duration-[900ms] ease-[cubic-bezier(0.3,0.9,0.4,1)] [backface-visibility:hidden] ${
            open ? "[transform:rotateY(-108deg)]" : "group-hover:[transform:rotateY(-8deg)]"
          } ${!open && !disabled ? "group-hover:shadow-gold/30" : ""}`}
          style={{ transitionDelay: open ? `${delayMs}ms` : "0ms" }}
        >
          <div className="absolute inset-[10%] rounded border-2 border-gold/30" />
          <div className="absolute inset-x-[10%] top-[52%] h-px bg-gold/20" />
          <span className="absolute inset-x-0 top-[18%] text-center font-display text-5xl leading-none text-gold drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)] sm:text-6xl">
            {number}
          </span>
          <span className="absolute right-[12%] top-[55%] h-3 w-3 rounded-full bg-gradient-to-br from-[#ffe9a8] to-gold shadow" />
        </div>
      </button>
      <p className="mt-2 w-full truncate text-center text-xs text-muted" title={movie?.title}>
        {open && movie ? (
          <span className={look === "winner" ? "font-semibold text-gold" : ""}>{movie.title}</span>
        ) : (
          " "
        )}
      </p>
      <p className="w-full truncate text-center text-[10px] text-muted">
        {openedBy ? `Opened by ${openedBy}` : " "}
      </p>
    </div>
  );
}
