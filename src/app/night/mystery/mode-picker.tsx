"use client";

import { MYSTERY_MODES, type MysteryMode } from "@/lib/doors-shared";

/** How the doors decide. Locked once a door is open. */
export function ModePicker({
  mode,
  locked,
  onChange,
}: {
  mode: MysteryMode;
  locked: boolean;
  onChange: (mode: MysteryMode) => void;
}) {
  return (
    <div role="radiogroup" aria-label="How the doors decide" className="space-y-1.5">
      {(Object.keys(MYSTERY_MODES) as MysteryMode[]).map((m) => (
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
          <span className={`block text-sm ${mode === m ? "text-gold" : ""}`}>
            {MYSTERY_MODES[m].name}
          </span>
          <span className="block text-xs text-muted">{MYSTERY_MODES[m].hint}</span>
        </button>
      ))}
      {locked && <p className="text-xs text-muted">Undo back to no open doors to change it.</p>}
    </div>
  );
}
