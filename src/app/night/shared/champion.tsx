"use client";

import Link from "next/link";
import { posterUrl } from "@/lib/tmdb-images";
import type { StageMovie } from "../spin/stage";

/** The last movie standing, after the reveal. */
export function Champion({
  title,
  movie,
  onObjection,
  onReveal,
}: {
  /** e.g. "The bracket has chosen" */
  title: string;
  movie: StageMovie;
  onObjection: () => void;
  onReveal: () => void;
}) {
  return (
    <section className="flex flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
      <button type="button" onClick={onReveal} aria-label="Replay the reveal">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={posterUrl(movie.posterPath, "w342") ?? "/poster-missing.svg"}
          alt=""
          className="aspect-[2/3] w-32 rounded-xl object-cover shadow-[0_0_40px_rgba(245,196,81,0.45)] ring-2 ring-gold sm:w-40"
        />
      </button>
      <div>
        <p className="text-sm uppercase tracking-widest text-gold">{title}</p>
        <p className="font-display text-4xl leading-none tracking-wide sm:text-5xl">
          {movie.title}
        </p>
        <p className="mt-1 text-sm text-muted">{movie.nominatedBy}&apos;s pick</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2 sm:justify-start">
          <Link href="/night/lock" className="btn-primary">
            Lock it in →
          </Link>
          <button
            className="btn-ghost border-marquee text-marquee hover:bg-marquee/10"
            onClick={onObjection}
          >
            🚨 OBJECTION!
          </button>
        </div>
      </div>
    </section>
  );
}
