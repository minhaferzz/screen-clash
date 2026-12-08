"use client";

/**
 * A game's house rule with a few options, e.g. how the doors decide. Locked once the
 * game has started.
 */
export function ModePicker<M extends string>({
  label,
  modes,
  mode,
  locked,
  lockedHint,
  onChange,
}: {
  label: string;
  modes: Record<M, { name: string; hint: string }>;
  mode: M;
  locked: boolean;
  /** Shown while locked: how to unlock it */
  lockedHint: string;
  onChange: (mode: M) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="space-y-1.5">
      {(Object.keys(modes) as M[]).map((m) => (
        <button
          key={m}
          role="radio"
          aria-checked={mode === m}
          disabled={locked && mode !== m}
          onClick={() => !locked && onChange(m)}
          className={`w-full rounded-lg border px-3 py-2 text-left transition ${
            mode === m
              ? "border-gold/60 bg-gold/10"
              : "border-border hover:border-gold/40 disabled:opacity-40 disabled:hover:border-border"
          }`}
        >
          <span className={`block text-sm ${mode === m ? "text-gold" : ""}`}>{modes[m].name}</span>
          <span className="block text-xs text-muted">{modes[m].hint}</span>
        </button>
      ))}
      {locked && <p className="text-xs text-muted">{lockedHint}</p>}
    </div>
  );
}
