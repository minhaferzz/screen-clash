"use client";

import { useEffect, useSyncExternalStore } from "react";
import { WinnerReveal, type StageMovie } from "./spin/stage";
import { sfx } from "./spin/sfx";
import { TIMING, effectiveIntensity, useShowSettings } from "./spin/show-settings";

const KEY = "mn-overruled";
const listeners = new Set<() => void>();

/** Called by the lock-in form just before it overrules the wheel. */
export function queueOverruleReveal(movie: StageMovie | null) {
  if (movie) sessionStorage.setItem(KEY, JSON.stringify(movie));
  else sessionStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

function useQueued() {
  const raw = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => sessionStorage.getItem(KEY),
    () => null,
  );
  return raw ? (JSON.parse(raw) as StageMovie) : null;
}

/** After an OBJECTION, the movie that overruled the wheel gets its own reveal. */
export function OverruleReveal() {
  const movie = useQueued();
  const settings = useShowSettings();
  const shown = movie !== null;
  useEffect(() => {
    if (!shown) return;
    sfx.fanfare();
    const t = window.setTimeout(() => queueOverruleReveal(null), 8000);
    return () => clearTimeout(t);
  }, [shown]);
  if (!movie) return null;
  return (
    <WinnerReveal
      movie={movie}
      stage="reveal"
      curtains={TIMING[effectiveIntensity(settings)].curtains}
      title="Overruled! We're watching"
      onClose={() => queueOverruleReveal(null)}
    />
  );
}
