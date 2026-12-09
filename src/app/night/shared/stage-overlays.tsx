"use client";

import { useGameBackend } from "./game-backend";
import { useState } from "react";
import { FaceOff, Objection, WinnerReveal, type StageMovie } from "../spin/stage";
import { sfx, unlockAudio } from "../spin/sfx";

export type StageOverlay =
  | { kind: "faceoff"; a: StageMovie; b: StageMovie }
  | { kind: "reveal"; movie: StageMovie; stage: "drumroll" | "reveal" }
  | { kind: "objection"; movie: StageMovie };

/** The full-screen moments every selector shares: face-off, winner reveal, OBJECTION. */
export function useStageOverlay() {
  const { navigate } = useGameBackend();
  const [overlay, setOverlay] = useState<StageOverlay | null>(null);

  /** Record scratch, VETOED, then off to lock in something else. */
  function objection(movie: StageMovie) {
    unlockAudio();
    sfx.scratch();
    window.setTimeout(() => sfx.stamp(), 250);
    setOverlay({ kind: "objection", movie });
    window.setTimeout(() => navigate("/night/lock?objection=1"), 1600);
  }

  return { overlay, setOverlay, objection };
}

export function StageOverlays({
  overlay,
  title,
  curtains,
  onClose,
  onObjection,
}: {
  overlay: StageOverlay | null;
  /** Above the winner, e.g. "Last one standing" */
  title: string;
  curtains: boolean;
  onClose: () => void;
  onObjection: (movie: StageMovie) => void;
}) {
  const { navigate } = useGameBackend();
  if (!overlay) return null;
  if (overlay.kind === "faceoff") return <FaceOff a={overlay.a} b={overlay.b} />;
  if (overlay.kind === "objection") return <Objection movie={overlay.movie} />;
  return (
    <WinnerReveal
      movie={overlay.movie}
      stage={overlay.stage}
      title={title}
      curtains={curtains}
      onLock={() => navigate("/night/lock")}
      onObjection={() => onObjection(overlay.movie)}
      onClose={onClose}
    />
  );
}
