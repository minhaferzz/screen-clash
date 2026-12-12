"use client";

import { useEffect, useState } from "react";
import { backdropUrl, posterUrl } from "@/lib/tmdb-images";
import { WinnerActions } from "../shared/winner-actions";

export type StageMovie = {
  movieId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  nominatedBy: string;
};

const MISSING = "/poster-missing.svg";

/**
 * A poster that never shows a broken image: if TMDB fails to serve one size (a CDN
 * hiccup, a blocked request), try a smaller one, then the placeholder.
 */
function Poster({
  movie,
  size = "w342",
  className,
  style,
}: {
  movie: StageMovie;
  size?: "w342" | "w500";
  className?: string;
  style?: React.CSSProperties;
}) {
  const sources = [
    posterUrl(movie.posterPath, size),
    size === "w500" ? posterUrl(movie.posterPath, "w342") : null,
    posterUrl(movie.posterPath, "w185"),
    MISSING,
  ].filter((s): s is string => !!s);
  const [attempt, setAttempt] = useState(0);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={sources[Math.min(attempt, sources.length - 1)]}
      alt=""
      className={className}
      style={style}
      onError={() => setAttempt((a) => (a < sources.length - 1 ? a + 1 : a))}
    />
  );
}

/** Chasing marquee bulbs around the wheel. */
export function MarqueeRing({ spinning }: { spinning: boolean }) {
  const n = 40;
  const chase = spinning ? 0.35 : 1.6;
  return (
    <svg
      viewBox="-300 -300 600 600"
      aria-hidden
      className="pointer-events-none absolute -inset-[6%] h-[112%] w-[112%]"
      style={{ ["--chase" as string]: `${chase}s` }}
    >
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return (
          <circle
            key={i}
            className="bulb"
            cx={Math.round(Math.sin(a) * 2920) / 10}
            cy={Math.round(-Math.cos(a) * 2920) / 10}
            r={5}
            fill="#ffe9a8"
            style={{
              animationDelay: `${-((i % 4) * chase) / 4}s`,
              filter: "drop-shadow(0 0 6px #f5c451)",
            }}
          />
        );
      })}
    </svg>
  );
}

function Overlay({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`fade-in fixed inset-0 z-50 flex items-center justify-center overflow-hidden ${className}`}
    >
      {children}
    </div>
  );
}

/** Film-leader countdown before the first spin. */
export function Countdown({ n }: { n: number }) {
  return (
    <Overlay className="bg-black/90">
      <div className="relative flex h-72 w-72 items-center justify-center rounded-full border-4 border-foreground/70 bg-[#d8d2c4] text-black">
        <div className="leader-sweep absolute inset-0 rounded-full bg-[conic-gradient(rgba(0,0,0,0.35)_0_25%,transparent_25%)]" />
        <div className="absolute h-full w-px bg-black/60" />
        <div className="absolute h-px w-full bg-black/60" />
        <div className="absolute inset-6 rounded-full border-2 border-black/60" />
        <span key={n} className="slam-in relative font-display text-[10rem] leading-none">
          {n}
        </span>
      </div>
    </Overlay>
  );
}

/** Final two: split-screen VS. */
export function FaceOff({ a, b }: { a: StageMovie; b: StageMovie }) {
  return (
    <Overlay className="bg-black/90">
      <div className="heart-zoom flex w-full max-w-5xl items-center justify-center gap-6 px-6 sm:gap-12">
        {[a, b].map((m, i) => (
          <div
            key={m.movieId}
            className={`${i === 0 ? "from-left" : "from-right"} flex w-2/5 max-w-xs flex-col items-center text-center`}
          >
            <Poster
              movie={m}
              className={`aspect-[2/3] w-full rounded-xl object-cover shadow-2xl ${
                i === 0 ? "shadow-[#3f6ea0]/60" : "shadow-marquee/60"
              }`}
            />
            <p className="mt-3 font-display text-3xl leading-none tracking-wide">{m.title}</p>
            <p className="text-sm text-muted">{m.nominatedBy}&apos;s pick</p>
          </div>
        ))}
      </div>
      <span
        className="slam-in absolute font-display text-[9rem] leading-none text-gold drop-shadow-[0_0_30px_rgba(232,54,79,0.9)]"
        style={{ animationDelay: "500ms" }}
      >
        VS
      </span>
    </Overlay>
  );
}

/** Popcorn and gold flecks raining down. */
function Confetti() {
  const [pieces] = useState(() =>
    Array.from({ length: 46 }, (_, i) => ({
      left: Math.random() * 100,
      drift: (Math.random() - 0.5) * 30,
      spin: (Math.random() - 0.5) * 1080,
      dur: 2.6 + Math.random() * 2.4,
      delay: Math.random() * 1.6,
      popcorn: i % 3 !== 0,
      size: 18 + Math.random() * 16,
    })),
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="confetti absolute top-0"
          style={
            {
              left: `${p.left}%`,
              fontSize: p.size,
              "--drift": `${p.drift}vw`,
              "--spin": `${p.spin}deg`,
              "--dur": `${p.dur}s`,
              "--delay": `${p.delay}s`,
            } as React.CSSProperties
          }
        >
          {p.popcorn ? "🍿" : <span className="block h-3 w-2 rounded-sm bg-gold" />}
        </span>
      ))}
    </div>
  );
}

/** "And the winner is…": drumroll, then curtains part on the winner in a spotlight. */
export function WinnerReveal({
  movie,
  stage,
  curtains,
  title = "The wheel has chosen",
  onLock,
  onObjection,
  onClose,
}: {
  movie: StageMovie;
  stage: "drumroll" | "reveal";
  curtains: boolean;
  title?: string;
  onLock?: () => void;
  onObjection?: () => void;
  onClose?: () => void;
}) {
  const backdrop = backdropUrl(movie.backdropPath, "w1280");
  useEffect(() => {
    if (stage !== "reveal" || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, onClose]);

  if (stage === "drumroll") {
    return (
      <Overlay className="bg-black">
        <div className="spotlight-sweep absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(245,196,81,0.25),transparent_35%)]" />
        <p className="relative px-4 text-center font-display text-4xl tracking-widest text-foreground/90 sm:text-5xl">
          And the movie is…
        </p>
      </Overlay>
    );
  }
  return (
    <Overlay className="bg-background">
      {backdrop && (
        <div
          className="absolute inset-0 scale-105 bg-cover bg-center opacity-45 blur-[2px]"
          style={{ backgroundImage: `url(${backdrop})` }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-black/45 to-background/90" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,transparent_25%,rgba(11,10,15,0.75)_100%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_34%,rgba(245,196,81,0.14),transparent_48%)]" />
      <Confetti />
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 z-20 flex size-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-sm text-foreground/80 transition hover:bg-white/15 hover:text-foreground"
        >
          ✕
        </button>
      )}

      <div className="relative flex max-h-full flex-col items-center overflow-y-auto px-6 py-10 text-center">
        <p className="inline-flex items-center rounded-full border border-gold/30 bg-gold/10 px-3.5 py-1 text-xs font-medium uppercase tracking-[0.22em] text-gold">
          {title}
        </p>
        <Poster
          movie={movie}
          size="w500"
          className="winner-rise mt-5 aspect-[2/3] w-52 rounded-xl object-cover ring-1 ring-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.85),0_0_40px_rgba(245,196,81,0.18)] sm:w-60"
          style={{ animationDelay: curtains ? "900ms" : "0ms" }}
        />
        <h2
          className="winner-rise mt-5 max-w-2xl text-balance font-display text-5xl leading-none tracking-wide sm:text-7xl"
          style={{ animationDelay: curtains ? "1100ms" : "150ms" }}
        >
          {movie.title}
        </h2>
        {(movie.year || movie.nominatedBy) && (
          <p
            className="winner-rise mt-2.5 text-sm text-muted"
            style={{ animationDelay: curtains ? "1200ms" : "250ms" }}
          >
            {movie.year}
            {movie.year && movie.nominatedBy && <span className="mx-1.5 text-white/25">·</span>}
            {movie.nominatedBy && (
              <>
                Nominated by <span className="text-foreground">{movie.nominatedBy}</span>
              </>
            )}
          </p>
        )}
        {(onLock || onObjection) && (
          <div
            className="winner-rise mt-6"
            style={{ animationDelay: curtains ? "1500ms" : "400ms" }}
          >
            <WinnerActions size="lg" onLock={onLock} onObjection={onObjection} />
          </div>
        )}
      </div>

      {curtains && (
        <>
          <div className="curtain curtain-left absolute inset-y-0 left-0 w-1/2 shadow-[10px_0_30px_rgba(0,0,0,0.6)]" />
          <div className="curtain curtain-right absolute inset-y-0 right-0 w-1/2 shadow-[-10px_0_30px_rgba(0,0,0,0.6)]" />
        </>
      )}
    </Overlay>
  );
}

/** Record scratch, VETOED. */
export function Objection({ movie }: { movie: StageMovie }) {
  return (
    <Overlay className="bg-black/90">
      <div className="relative">
        <Poster
          movie={movie}
          className="aspect-[2/3] w-56 rounded-xl object-cover opacity-60 grayscale"
        />
        <span className="slam-in absolute inset-x-[-30%] top-1/3 rounded-lg border-8 border-marquee bg-black/40 py-2 text-center font-display text-5xl tracking-widest text-marquee sm:text-7xl">
          VETOED
        </span>
      </div>
      <p className="absolute bottom-[12%] animate-pulse font-display text-3xl tracking-widest text-marquee sm:text-5xl">
        🚨 OBJECTION! 🚨
      </p>
    </Overlay>
  );
}
