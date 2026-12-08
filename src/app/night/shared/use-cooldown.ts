"use client";

import { useEffect, useRef, useState } from "react";
import { ROUND_COOLDOWN_MS } from "@/lib/game-timing";

/**
 * The gap the server keeps between a chance game's rounds, counted down here so the play
 * button doesn't look ready before the server will take the next round. Call `mark()`
 * when a round arrives; `left` is the whole seconds still to go (0 when ready).
 */
export function useCooldown() {
  const until = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const [left, setLeft] = useState(0);

  const tick = () => {
    const ms = until.current - Date.now();
    setLeft(ms > 0 ? Math.ceil(ms / 1000) : 0);
    if (ms <= 0) {
      window.clearInterval(timer.current);
      timer.current = undefined;
    }
  };

  function mark() {
    until.current = Date.now() + ROUND_COOLDOWN_MS;
    tick();
    if (timer.current === undefined) timer.current = window.setInterval(tick, 250);
  }

  /** Forget it (the round was undone or reset: the server no longer counts it). */
  function clear() {
    until.current = 0;
    tick();
  }

  useEffect(() => () => window.clearInterval(timer.current), []);

  return { left, mark, clear };
}
