"use client";

import { unlockAudio } from "../spin/sfx";

/** One size for both states, so nothing jumps when a round starts or ends. */
const BOX = "h-14 w-full max-w-72 px-6";

/**
 * A chance game's main button: play a round (SPIN, Drop the token…), skip to the result
 * while one is playing, or say what it's waiting for until the next round can start.
 * Every state is the same size.
 */
export function PlayControl({
  playing,
  waiting,
  label,
  disabled,
  onPlay,
  onSkip,
  className = "mt-6",
}: {
  playing: boolean;
  /** Not ready yet, and why, e.g. "Ready in 3…"; null when it is */
  waiting?: string | null;
  /** e.g. "SPIN" */
  label: string;
  disabled: boolean;
  onPlay: () => void;
  onSkip: () => void;
  /** Spacing around it */
  className?: string;
}) {
  return playing ? (
    <button className={`btn-secondary ${BOX} ${className}`} onClick={onSkip}>
      Skip to the result ⏭
    </button>
  ) : waiting ? (
    <div
      role="status"
      className={`flex items-center justify-center gap-2 rounded-lg border border-dashed border-border text-muted ${BOX} ${className}`}
    >
      <span aria-hidden className="h-2 w-2 animate-pulse rounded-full bg-gold" />
      {waiting}
    </div>
  ) : (
    <button
      className={`btn-primary ${BOX} font-display text-2xl tracking-widest ${className}`}
      disabled={disabled}
      onClick={() => {
        unlockAudio();
        onPlay();
      }}
    >
      {label}
    </button>
  );
}
