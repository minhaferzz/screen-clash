"use client";

import Link from "next/link";

/** Undo, start over, or skip the bracket. */
export function HouseRules({
  canUndo,
  disabled,
  onUndo,
  onReset,
}: {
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
