"use client";

import Link from "next/link";
import { useGameBackend } from "./game-backend";

/**
 * A selector's House rules panel: its own switches (children), Undo, Start over (which
 * reopens nominations) and a way to skip the game and just pick.
 */
export function HouseRules({
  noun,
  canUndo,
  disabled,
  onUndo,
  onReset,
  children,
}: {
  /** The selector in a sentence, e.g. "the bracket" */
  noun: string;
  canUndo: boolean;
  disabled: boolean;
  onUndo: () => void;
  onReset: () => void;
  children?: React.ReactNode;
}) {
  const Noun = noun[0].toUpperCase() + noun.slice(1);
  const { demo } = useGameBackend();
  return (
    <section className="card space-y-3 p-4">
      <header>
        <h2 className="font-display text-xl tracking-wider text-gold">House rules</h2>
        <p className="text-xs text-muted">{Noun} suggests. You decide.</p>
      </header>
      {children}
      <div className="grid grid-cols-2 gap-2">
        <button
          className="btn-secondary flex-col gap-0.5 px-1 py-2 text-xs"
          disabled={disabled || !canUndo}
          onClick={onUndo}
        >
          <span aria-hidden className="text-base leading-none">
            ↩
          </span>
          Undo
        </button>
        <button
          className="btn-secondary flex-col gap-0.5 px-1 py-2 text-xs"
          disabled={disabled}
          onClick={() => {
            if (window.confirm(`Throw out ${noun} and reopen nominations?`)) onReset();
          }}
        >
          <span aria-hidden className="text-base leading-none">
            ⟲
          </span>
          Start over
        </button>
      </div>
      {!demo && (
        <Link href="/night/lock" className="block text-xs text-gold hover:underline">
          Skip {noun} and pick →
        </Link>
      )}
    </section>
  );
}

/** A labelled on/off switch for House rules. */
export function RuleSwitch({
  label,
  hint,
  on,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-3 text-left disabled:opacity-60"
    >
      <span>
        <span className="block">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <span
        aria-hidden
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-gold" : "bg-surface-2 ring-1 ring-border"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full shadow transition-all ${on ? "left-[18px] bg-black" : "left-0.5 bg-muted"}`}
        />
      </span>
    </button>
  );
}
