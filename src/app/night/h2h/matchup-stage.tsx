"use client";

import { posterUrl } from "@/lib/tmdb-images";
import type { StageMovie } from "../spin/stage";

export type Decision = { winner: number; by: string };

/**
 * The matchup being played: two posters, VS between them. Tapping a poster picks it as
 * the winner, or, while live votes are on, votes for it. Once decided, the loser gets
 * knocked out and the winner says who picked it.
 */
export function MatchupStage({
  heading,
  a,
  b,
  decision,
  disabled,
  voting = false,
  myVote = null,
  onPick,
  footer,
}: {
  heading: React.ReactNode;
  a: StageMovie;
  b: StageMovie;
  decision: Decision | null;
  disabled: boolean;
  /** Tapping a poster votes for it rather than picking the winner */
  voting?: boolean;
  myVote?: number | null;
  onPick: (movieId: number) => void;
  /** Shown under the posters while the matchup is open (the vote panel) */
  footer?: React.ReactNode;
}) {
  return (
    <section aria-label="Current matchup" className="flex flex-col items-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">{heading}</p>
      <div className="relative mt-4 grid w-full max-w-2xl grid-cols-2 gap-4 sm:gap-10">
        {[a, b].map((m, i) => (
          <Contender
            key={m.movieId}
            movie={m}
            side={i === 0 ? "left" : "right"}
            state={!decision ? "open" : decision.winner === m.movieId ? "won" : "lost"}
            by={decision?.by ?? null}
            voting={voting}
            voted={myVote === m.movieId}
            disabled={disabled || decision !== null}
            onPick={() => onPick(m.movieId)}
          />
        ))}
        <span
          aria-hidden
          className={`pointer-events-none absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 font-display text-5xl text-gold drop-shadow-[0_0_20px_rgba(232,54,79,0.9)] transition-opacity sm:text-7xl ${
            decision ? "opacity-0" : "opacity-100"
          }`}
        >
          VS
        </span>
      </div>
      <div className="mt-4 w-full">
        {decision ? (
          <p className="text-center text-xs text-muted">{decision.by} picked the winner.</p>
        ) : (
          (footer ?? (
            <p className="text-center text-xs text-muted">
              Tap the poster that wins. The first tap counts; Undo takes it back.
            </p>
          ))
        )}
      </div>
    </section>
  );
}

function Contender({
  movie,
  side,
  state,
  by,
  voting,
  voted,
  disabled,
  onPick,
}: {
  movie: StageMovie;
  side: "left" | "right";
  state: "open" | "won" | "lost";
  by: string | null;
  voting: boolean;
  voted: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  const knocked =
    side === "left"
      ? "-translate-x-6 -rotate-12 translate-y-6"
      : "translate-x-6 rotate-12 translate-y-6";
  return (
    <div className="flex min-w-0 flex-col items-center text-center">
      <button
        type="button"
        disabled={disabled}
        onClick={onPick}
        aria-label={voting ? `Vote for ${movie.title}` : `${movie.title} wins`}
        aria-pressed={voting ? voted : undefined}
        className={`group relative w-full max-w-64 rounded-xl transition duration-500 ${
          state === "won" ? "scale-105" : state === "lost" ? `${knocked} opacity-40 grayscale` : ""
        } ${state === "open" && !disabled ? "hover:-translate-y-1" : ""}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={posterUrl(movie.posterPath, "w342") ?? "/poster-missing.svg"}
          alt=""
          className={`aspect-[2/3] w-full rounded-xl object-cover shadow-2xl transition ${
            side === "left" ? "shadow-[#3f6ea0]/50" : "shadow-marquee/50"
          } ${state === "won" || (state === "open" && voted) ? "ring-4 ring-gold" : ""} ${
            state === "open" && !disabled ? "group-hover:ring-4 group-hover:ring-gold/70" : ""
          }`}
        />
        {state === "open" && !disabled && (
          <span className="absolute inset-x-3 bottom-3 rounded-lg bg-black/80 py-2 text-sm font-semibold text-gold opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
            {voting ? (voted ? "Your vote" : "Vote for this") : "Pick this one"}
          </span>
        )}
        {state === "open" && voted && (
          <span className="absolute -top-2 right-2 rounded-full bg-gold px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-black shadow">
            Your vote
          </span>
        )}
        {state === "lost" && (
          <span className="slam-in absolute inset-x-[10%] top-1/3 -rotate-12 rounded-md border-4 border-marquee bg-black/60 py-1 font-display text-3xl tracking-widest text-marquee sm:text-5xl">
            OUT
          </span>
        )}
      </button>
      <p className="mt-3 line-clamp-2 font-display text-2xl leading-none tracking-wide sm:text-3xl">
        {movie.title}
      </p>
      <p className="mt-1 text-xs text-muted sm:text-sm">
        {state === "won" && by ? (
          <span className="text-gold">{by} picked it</span>
        ) : state === "lost" ? (
          `RIP, ${movie.nominatedBy}'s pick`
        ) : (
          <>
            {movie.year} · {movie.nominatedBy}&apos;s pick
          </>
        )}
      </p>
    </div>
  );
}
