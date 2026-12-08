"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SELECTORS, gameNames, type Family, type Selector, type SelectorId } from "@/lib/selectors";
import { SelectorIcon } from "@/components/selector-icon";
import { startSurprise } from "../actions";

/** Roll the names at least this long, then slow down and land. */
const ROLL_MS = 1400;
const LAND_MS = 1100;

/**
 * Surprise me: the server draws a game from this family; meanwhile the card flicks
 * through the family's games like a slot machine, then lands on the draw.
 */
export function SurpriseMe({
  cycleId,
  pool,
  family,
  disabled,
}: {
  cycleId: number;
  /** The games it may draw */
  pool: Selector[];
  family: Family;
  disabled: boolean;
}) {
  const router = useRouter();
  const games = pool;
  const [rolling, setRolling] = useState<SelectorId | null>(null);
  const [landed, setLanded] = useState<SelectorId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function go() {
    setError(null);
    setLanded(null);
    const started = performance.now();
    let i = 0;
    let delay = 80;
    let target: SelectorId | null = null;
    const tick = () => {
      i = (i + 1) % games.length;
      setRolling(games[i].id);
      const elapsed = performance.now() - started;
      if (target && elapsed > ROLL_MS) {
        delay *= 1.35; // slow down
        if (delay > 320 && games[i].id === target) {
          setLanded(target);
          const href = SELECTORS[target].href;
          timer.current = window.setTimeout(() => router.push(href), LAND_MS);
          return;
        }
      }
      timer.current = window.setTimeout(tick, delay);
    };
    tick();
    const out = await startSurprise(cycleId, family);
    if (out.error || !out.selector) {
      window.clearTimeout(timer.current);
      setRolling(null);
      setError(out.error ?? "Couldn't draw a game");
      return;
    }
    target = out.selector;
  }

  const shown = landed ?? rolling;
  return (
    <div className="card flex h-full flex-col items-center justify-center gap-3 border-dashed p-5 text-center">
      {shown ? (
        <>
          <SelectorIcon id={shown} className={`size-10 ${landed ? "text-gold" : "text-muted"}`} />
          <p
            className={`font-display text-3xl leading-none tracking-wide ${landed ? "slam-in text-gold" : ""}`}
          >
            {SELECTORS[shown].name}
            {landed && " it is!"}
          </p>
        </>
      ) : (
        <>
          <span aria-hidden className="text-4xl">
            🎁
          </span>
          <p className="font-display text-3xl leading-none tracking-wide">Surprise me</p>
          <p className="text-sm text-muted">Draws {gameNames(games, "or")} at random.</p>
        </>
      )}
      <button
        className="btn-secondary"
        disabled={disabled || rolling !== null}
        onClick={() => void go()}
      >
        {rolling ? "Drawing…" : "Draw a game"}
      </button>
      {error && <p className="text-xs text-marquee">{error}</p>}
    </div>
  );
}
