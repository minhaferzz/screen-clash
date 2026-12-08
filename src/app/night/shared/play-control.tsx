"use client";

import { unlockAudio } from "../spin/sfx";

/** One size for both states, so nothing jumps when a round starts or ends. */
const BOX = "h-14 w-full max-w-72 px-6";

/**
 * A chance game's main button: play a round (SPIN, Drop the token…), or skip to the
 * result while one is playing. Both states are the same size.
 */
export function PlayControl({
  playing,
  label,
  disabled,
  onPlay,
  onSkip,
  className = "mt-6",
}: {
  playing: boolean;
  /** e.g. "SPIN" */
  label: string;
  disabled: boolean;
  onPlay: () => void;
  onSkip: () => void;
  /** Spacing around it */
  className?: string;
}) {
  return playing ? (
    <button className={`btn-ghost ${BOX} ${className}`} onClick={onSkip}>
      Skip to the result ⏭
    </button>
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
