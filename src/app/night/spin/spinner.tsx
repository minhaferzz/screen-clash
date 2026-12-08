"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCycleEvents } from "@/lib/use-cycle-events";
import type { CycleEvent } from "@/lib/realtime-shared";
import { posterUrl } from "@/lib/tmdb-images";
import { Wheel } from "./wheel";
import { resetSpinner, respin, spin, undoSpin, type SpinResult } from "../actions";

type WheelMovie = {
  movieId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  nominatedBy: string;
  eliminatedRound: number | null;
};

type SpinEvent = Extract<CycleEvent, { type: "spin" }>;

const SPIN_MS = 4500;
const EJECT_MS = 1200;
const CLOSE_MS = 700;
const BANNER_LINGER_MS = 1200;

type Anim = {
  /** The wheel as it was before this spin, from the server's event */
  lineup: WheelMovie[];
  ejectedId: number;
  phase: "spin" | "eject" | "close";
  /** 0 → 1 within the eject / close phases */
  progress: number;
};

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/**
 * The server decides each elimination; every connected screen receives the same event
 * and plays the same sequence: spin to the slice → throw it out → close the gap.
 */
export function Spinner({
  cycleId,
  nominees,
  log,
  locked,
}: {
  cycleId: number;
  nominees: WheelMovie[];
  log: { id: number; round: number; title: string }[];
  locked: boolean;
}) {
  const router = useRouter();
  const byId = new Map(nominees.map((n) => [n.movieId, n]));
  const remaining = nominees.filter((n) => n.eliminatedRound === null);

  const [rotation, setRotation] = useState(0);
  const [anim, setAnim] = useState<Anim | null>(null);
  /**
   * The movie we just threw out. Hidden from the wheel until the refreshed nominee list
   * (which no longer has it) arrives, so it doesn't flash back in.
   */
  const [lastEjected, setLastEjected] = useState<number | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef(new Set<number>());
  const rotationRef = useRef(0);
  const timers = useRef<{ raf?: number; timeouts: number[] }>({ timeouts: [] });

  const animating = anim !== null;

  function cancelTimers() {
    if (timers.current.raf) cancelAnimationFrame(timers.current.raf);
    timers.current.timeouts.forEach((t) => clearTimeout(t));
    timers.current = { timeouts: [] };
  }

  function later(fn: () => void, ms: number) {
    timers.current.timeouts.push(window.setTimeout(fn, ms));
  }

  /** Run `onFrame(progress)` every frame for `ms`, then `onDone`. */
  function tween(ms: number, onFrame: (p: number) => void, onDone: () => void) {
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      onFrame(p);
      if (p < 1) timers.current.raf = requestAnimationFrame(step);
      else onDone();
    };
    timers.current.raf = requestAnimationFrame(step);
  }

  function play(e: SpinEvent) {
    if (seen.current.has(e.spinId)) return;
    seen.current.add(e.spinId);

    const lineup = e.wheel.map((id) => byId.get(id));
    const k = e.wheel.indexOf(e.eliminatedMovieId);
    if (lineup.some((m) => !m) || k < 0) {
      router.refresh(); // our copy is stale; just catch up
      return;
    }
    const movies = lineup as WheelMovie[];
    const n = movies.length;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // 1. Spin: land the chosen slice under the pointer (top), after 5 full turns.
    const slice = 360 / n;
    const jitter = (Math.random() - 0.5) * slice * 0.6;
    const current = rotationRef.current;
    const delta = (((-(k * slice + slice / 2 + jitter) - current) % 360) + 360) % 360;
    const target = current + 5 * 360 + delta;

    // Centre of the thrown slice (wheel degrees) while its weight shrinks from 1 to 0.
    // Counter-rotating by its drift keeps the closing gap under the pointer.
    const centerAt = (w: number) => (360 * (k + w / 2)) / (n - 1 + w);
    const finalRotation = target + centerAt(1) - centerAt(0);

    cancelTimers();
    setLastEjected(null);
    setBanner(null);
    setAnim({ lineup: movies, ejectedId: e.eliminatedMovieId, phase: "spin", progress: 0 });
    // Let the new lineup paint before starting the CSS transition.
    requestAnimationFrame(() => requestAnimationFrame(() => setRotation(target)));

    const title = byId.get(e.eliminatedMovieId)!.title;
    later(() => {
      setBanner(`💥 ${title} is out!`);
      // 2. Throw it out.
      tween(
        reduceMotion ? 1 : EJECT_MS,
        (p) => setAnim((a) => a && { ...a, phase: "eject", progress: p }),
        () =>
          // 3. Close the gap.
          tween(
            reduceMotion ? 1 : CLOSE_MS,
            (p) => {
              const w = 1 - easeInOut(p);
              setAnim((a) => a && { ...a, phase: "close", progress: p });
              setRotation(target + centerAt(1) - centerAt(w));
            },
            () => {
              rotationRef.current = finalRotation;
              setRotation(finalRotation);
              setLastEjected(e.eliminatedMovieId);
              setAnim(null);
              router.refresh();
              later(() => setBanner(null), BANNER_LINGER_MS);
            },
          ),
      );
    }, SPIN_MS + 150);
  }

  useEffect(() => cancelTimers, []);

  const connected = useCycleEvents(cycleId, (e) => {
    if (e.type === "spin") {
      play(e);
    } else {
      setLastEjected(null);
      router.refresh();
    }
  });

  async function run(action: () => Promise<SpinResult | { error?: string }>) {
    setError(null);
    setBusy(true);
    try {
      const out = await action();
      if (out.error) setError(out.error);
      // If the live connection is down, animate from our own result.
      if ("event" in out && out.event) play(out.event);
      else if (!out.error) setLastEjected(null);
    } finally {
      setBusy(false);
    }
  }

  const onWheel = remaining.filter((m) => m.movieId !== lastEjected);
  const winner = !animating && onWheel.length === 1 && log.length > 0 ? onWheel[0] : null;
  const canSpin = !locked && !animating && !busy && onWheel.length >= 2;

  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_280px]">
      <div className="flex flex-col items-center">
        <div className="relative">
          {/* Pointer */}
          <div className="absolute left-1/2 top-[-14px] z-10 -translate-x-1/2 border-x-[14px] border-t-[24px] border-x-transparent border-t-gold drop-shadow" />
          {anim ? (
            <Wheel
              movies={anim.lineup}
              rotation={rotation}
              transitionMs={anim.phase === "spin" ? SPIN_MS : 0}
              ejecting={
                anim.phase === "eject" ? { movieId: anim.ejectedId, progress: anim.progress } : null
              }
              hiddenId={anim.phase === "close" ? anim.ejectedId : null}
              weights={
                anim.phase === "close"
                  ? anim.lineup.map((m) =>
                      m.movieId === anim.ejectedId ? 1 - easeInOut(anim.progress) : 1,
                    )
                  : undefined
              }
            />
          ) : (
            <Wheel
              movies={remaining.filter((m) => m.movieId !== lastEjected)}
              rotation={rotation}
            />
          )}
          {banner && (
            <div className="absolute inset-0 flex items-center justify-center">
              <p className="rounded-xl bg-black/80 px-6 py-3 font-display text-4xl tracking-wide text-marquee">
                {banner}
              </p>
            </div>
          )}
        </div>

        {winner ? (
          <div className="mt-8 flex items-center gap-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(winner.posterPath, "w185") ?? "/poster-missing.svg"}
              alt=""
              className="aspect-[2/3] w-24 rounded-lg object-cover shadow-lg shadow-black"
            />
            <div>
              <p className="text-sm uppercase tracking-widest text-gold">The wheel has chosen</p>
              <p className="font-display text-5xl tracking-wide">{winner.title}</p>
              <Link href="/night/lock" className="btn-primary mt-3">
                Lock it in →
              </Link>
            </div>
          </div>
        ) : (
          <button
            className="btn-primary mt-8 px-10 py-3 font-display text-3xl tracking-widest"
            disabled={!canSpin}
            onClick={() => run(() => spin(cycleId))}
          >
            {animating ? "Spinning…" : "SPIN"}
          </button>
        )}

        {error && <p className="mt-3 text-sm text-marquee">{error}</p>}
        {locked && (
          <p className="mt-3 text-sm text-muted">
            A movie is locked in.{" "}
            <Link href="/night" className="underline">
              Change the pick
            </Link>{" "}
            to spin again.
          </p>
        )}
        {!locked && remaining.length < 2 && log.length === 0 && (
          <p className="mt-3 text-sm text-muted">
            Need at least two nominees.{" "}
            <Link href="/night" className="underline">
              Nominate some
            </Link>
            .
          </p>
        )}
      </div>

      <aside className="space-y-6">
        <div className="card p-4">
          <h2 className="font-display text-2xl tracking-wide text-gold">Eliminated</h2>
          {log.length === 0 ? (
            <p className="mt-2 text-sm text-muted">Nobody yet.</p>
          ) : (
            <ol className="mt-2 space-y-1 text-sm">
              {log.map((l) => (
                <li key={l.id}>
                  <span className="text-muted">Round {l.round}:</span> {l.title}
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="card space-y-2 p-4 text-sm">
          <h2 className="font-display text-2xl tracking-wide text-gold">House rules</h2>
          <p className="text-muted">It&apos;s just a suggestion. Bend it however you like.</p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              className="btn-ghost px-3 py-1 text-sm"
              disabled={locked || animating || busy || log.length === 0}
              onClick={() => run(() => undoSpin(cycleId))}
            >
              ↩ Undo last
            </button>
            <button
              className="btn-ghost px-3 py-1 text-sm"
              disabled={locked || animating || busy || log.length === 0}
              onClick={() => run(() => respin(cycleId))}
            >
              🔁 Re-spin last
            </button>
            <button
              className="btn-ghost px-3 py-1 text-sm"
              disabled={locked || animating || busy || log.length === 0}
              onClick={() => {
                if (window.confirm("Put every movie back on the wheel and reopen nominations?")) {
                  run(() => resetSpinner(cycleId));
                }
              }}
            >
              ⟲ Reset all
            </button>
          </div>
          <Link href="/night/lock" className="block pt-2 text-gold underline">
            Skip the wheel and pick →
          </Link>
        </div>

        <p className="flex items-center gap-2 text-xs text-muted">
          <span
            className={`inline-block h-2 w-2 rounded-full ${connected ? "bg-emerald-400" : "bg-muted"}`}
          />
          {connected ? "Live: everyone sees the same spin" : "Offline: only you see your spins"}
        </p>
      </aside>
    </div>
  );
}
