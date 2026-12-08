"use client";

import type { VoteState } from "@/lib/bracket-shared";
import type { StageMovie } from "../spin/stage";

/**
 * Under the matchup while votes are on. Before the tally is shown: how many have voted
 * and a Show votes button. After: the tally, and a button per movie to call the winner
 * (votes are advice, so anyone can overrule them).
 */
export function VotePanel({
  votes,
  a,
  b,
  disabled,
  onShow,
  onPick,
}: {
  votes: VoteState;
  a: StageMovie;
  b: StageMovie;
  disabled: boolean;
  onShow: () => void;
  onPick: (movieId: number) => void;
}) {
  const mine = votes.mine === a.movieId ? a : votes.mine === b.movieId ? b : null;

  if (!votes.tally) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 text-center">
        <p className="text-sm text-muted">
          {mine ? (
            <>
              You voted for <span className="text-foreground">{mine.title}</span>. Tap the other
              poster to change it.
            </>
          ) : (
            "Tap the poster you'd watch to vote."
          )}
        </p>
        <VoteCount count={votes.count} members={votes.members} />
        <button className="btn-primary px-6" disabled={disabled} onClick={onShow}>
          Show votes
        </button>
        <p className="text-xs text-muted">
          The tally stays hidden until someone shows it, so nobody piles onto the leader.
        </p>
      </div>
    );
  }

  const total = Math.max(1, votes.count);
  return (
    <div className="mx-auto w-full max-w-md space-y-3">
      <ul className="space-y-2">
        {[a, b].map((m) => {
          const n = votes.tally?.[m.movieId] ?? 0;
          return (
            <li key={m.movieId}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="truncate">{m.title}</span>
                <span className="shrink-0 tabular-nums text-muted">
                  {n} vote{n === 1 ? "" : "s"}
                </span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2">
                <div
                  className="h-full rounded-full bg-gold transition-[width] duration-700"
                  style={{ width: `${(n / total) * 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      <p className="text-center text-xs text-muted">
        {votes.count} of {votes.members} voted. Votes are advice: call it either way.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {[a, b].map((m) => (
          <button
            key={m.movieId}
            className="btn-secondary min-w-0 px-3"
            disabled={disabled}
            onClick={() => onPick(m.movieId)}
          >
            <span className="truncate">{m.title}</span>
            <span className="shrink-0">wins</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** "3 of 6 voted", with a dot per member. */
function VoteCount({ count, members }: { count: number; members: number }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div aria-hidden className="flex gap-1.5">
        {Array.from({ length: members }, (_, i) => (
          <span
            key={i}
            className={`h-2.5 w-2.5 rounded-full transition ${i < count ? "bg-gold" : "bg-surface-2 ring-1 ring-border"}`}
          />
        ))}
      </div>
      <p className="text-xs text-muted">
        {count} of {members} voted
      </p>
    </div>
  );
}
