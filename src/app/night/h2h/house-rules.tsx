"use client";

import Link from "next/link";

/** Undo, start over, or skip the bracket. */
export function HouseRules({
  liveVotes,
  onLiveVotes,
  canUndo,
  disabled,
  onUndo,
  onReset,
}: {
  liveVotes: boolean;
  onLiveVotes: (on: boolean) => void;
  canUndo: boolean;
  disabled: boolean;
  onUndo: () => void;
  onReset: () => void;
}) {
  return (
    <section className="card space-y-3 p-4">
      <header>
        <h2 className="font-display text-xl tracking-wider text-gold">House rules</h2>
        <p className="text-xs text-muted">The bracket suggests. You decide.</p>
      </header>
      <button
        role="switch"
        aria-checked={liveVotes}
        disabled={disabled}
        onClick={() => onLiveVotes(!liveVotes)}
        className="flex w-full items-center justify-between gap-3 text-left disabled:opacity-60"
      >
        <span>
          <span className="block">Live votes</span>
          <span className="block text-xs text-muted">
            {liveVotes
              ? "Everyone votes, then someone calls it"
              : "Tapping a poster picks the winner"}
          </span>
        </span>
        <span
          aria-hidden
          className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${liveVotes ? "bg-gold" : "bg-surface-2 ring-1 ring-border"}`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full shadow transition-all ${liveVotes ? "left-[18px] bg-black" : "left-0.5 bg-muted"}`}
          />
        </span>
      </button>
      <div className="grid grid-cols-2 gap-2">
        <button
          className="btn-ghost flex-col gap-0.5 px-1 py-2 text-xs"
          disabled={disabled || !canUndo}
          onClick={onUndo}
        >
          <span aria-hidden className="text-base leading-none">
            ↩
          </span>
          Undo
        </button>
        <button
          className="btn-ghost flex-col gap-0.5 px-1 py-2 text-xs"
          disabled={disabled}
          onClick={() => {
            if (window.confirm("Throw out the bracket and reopen nominations?")) onReset();
          }}
        >
          <span aria-hidden className="text-base leading-none">
            ⟲
          </span>
          Start over
        </button>
      </div>
      <Link href="/night/lock" className="block text-xs text-gold hover:underline">
        Skip the bracket and pick →
      </Link>
    </section>
  );
}
