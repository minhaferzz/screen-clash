"use client";

import { useEffect, useRef, useState } from "react";

/**
 * A cancellable, skippable timeline for a show (a spin, a fuse, a drop). Start a new run
 * with `begin()`, which cancels whatever was playing; `wait(id, ms)` and `tween(...)`
 * resolve false once that run is cancelled, and right away while skipping. `running` is
 * true from `begin()` until `end()` or a cancel. Cancels on unmount.
 */
export function useSequence() {
  const runId = useRef(0);
  const skipping = useRef(false);
  const pending = useRef(new Set<() => void>());
  const frame = useRef<number | undefined>(undefined);
  const [running, setRunning] = useState(false);

  const flush = () => {
    const all = [...pending.current];
    pending.current.clear();
    all.forEach((r) => r());
  };
  const stop = () => {
    runId.current++;
    if (frame.current) cancelAnimationFrame(frame.current);
    flush();
  };
  /** Is run `id` still the current one (not cancelled or replaced)? */
  const alive = (id: number) => runId.current === id;

  /** Start a run (cancelling the last one); returns its id. */
  function begin() {
    stop();
    skipping.current = false;
    setRunning(true);
    return runId.current;
  }

  /** Stop whatever is playing (a new event arrived, or we unmounted). */
  function cancel() {
    stop();
    setRunning(false);
  }

  function wait(id: number, ms: number) {
    return new Promise<boolean>((resolve) => {
      if (skipping.current || ms <= 0) return resolve(alive(id));
      const done = () => {
        clearTimeout(t);
        pending.current.delete(done);
        resolve(alive(id));
      };
      const t = window.setTimeout(done, ms);
      pending.current.add(done);
    });
  }

  /** Call `onFrame(progress 0…1)` every frame for `ms`; jumps to 1 while skipping. */
  function tween(id: number, ms: number, onFrame: (p: number) => void) {
    return new Promise<boolean>((resolve) => {
      const t0 = performance.now();
      const step = (now: number) => {
        if (!alive(id)) return resolve(false);
        const p = skipping.current || ms <= 1 ? 1 : Math.min(1, (now - t0) / ms);
        onFrame(p);
        if (p < 1) frame.current = requestAnimationFrame(step);
        else resolve(true);
      };
      frame.current = requestAnimationFrame(step);
    });
  }

  /** Run an effect (a sound, a shake) only while playing normally, not while skipping. */
  const fx = (f: () => void) => {
    if (!skipping.current) f();
  };

  /** Fast-forward the current run to its result. */
  const skip = () => {
    skipping.current = true;
    flush();
  };

  /** True while fast-forwarding. */
  const isSkipping = () => skipping.current;
  /** The run has finished: back to playing normally. */
  const end = () => {
    skipping.current = false;
    setRunning(false);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => stop(), []);

  return { begin, alive, wait, tween, fx, skip, cancel, isSkipping, end, running };
}
