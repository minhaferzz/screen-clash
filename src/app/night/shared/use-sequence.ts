"use client";

import { useEffect, useRef } from "react";

/**
 * A cancellable, skippable timeline for a show (a spin, a fuse, a drop). Start a new run
 * with `begin()`, which cancels whatever was playing; `wait(id, ms)` resolves false once
 * that run is cancelled, and immediately while skipping. Cancels on unmount.
 */
export function useSequence() {
  const runId = useRef(0);
  const skipping = useRef(false);
  const pending = useRef(new Set<() => void>());

  const flush = () => {
    const all = [...pending.current];
    pending.current.clear();
    all.forEach((r) => r());
  };
  const cancel = () => {
    runId.current++;
    flush();
  };
  const alive = (id: number) => runId.current === id;

  function begin() {
    cancel();
    skipping.current = false;
    return runId.current;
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
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => () => cancel(), []);

  return { begin, wait, fx, skip, cancel, isSkipping, end };
}
