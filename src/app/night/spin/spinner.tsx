"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCycleEvents } from "@/lib/use-cycle-events";
import type { CycleEvent } from "@/lib/realtime-shared";
import { posterUrl } from "@/lib/tmdb-images";
import { Wheel } from "./wheel";
import { Countdown, FaceOff, MarqueeRing, Objection, WinnerReveal, type StageMovie } from "./stage";
import { sfx, unlockAudio } from "./sfx";
import {
  TIMING,
  effectiveIntensity,
  updateShowSettings,
  useShowSettings,
  type Intensity,
} from "./show-settings";
import { resetSpinner, respin, spin, undoSpin, type SpinResult } from "../actions";

type WheelMovie = StageMovie & { eliminatedRound: number | null };

type SpinEvent = Extract<CycleEvent, { type: "spin" }>;

type Anim = {
  /** The wheel as it was before this spin, from the server's event */
  lineup: WheelMovie[];
  ejectedId: number;
  variant: string;
  /** Spin round being shown; the log hides it until the wheel stops */
  round: number;
  phase: "spin" | "eject" | "close";
  /** 0 → 1 within the eject / close phases */
  progress: number;
};

type Overlay =
  | { kind: "countdown"; n: number }
  | { kind: "faceoff"; a: WheelMovie; b: WheelMovie }
  | { kind: "reveal"; movie: WheelMovie; stage: "drumroll" | "reveal" }
  | { kind: "objection"; movie: WheelMovie };

const EXIT_LINES: Record<string, string> = {
  burn: "🔥 Torched!",
  shatter: "💥 Shattered!",
  rejected: "🚫 Rejected!",
  projector: "📽️ Melted!",
  trapdoor: "🕳️ Down the hatch!",
  anvil: "🔨 Flattened!",
  abducted: "🛸 Abducted!",
  sniped: "🎯 Sniped!",
  guillotine: "🪓 Off with its head!",
  dynamite: "🧨 KABOOM!",
  uppercut: "🥊 Uppercut!",
  freeze: "🧊 Deep freeze!",
  fireball: "☄️ Fireball!",
  groundpound: "👊 Ground pound!",
  gameover: "👾 GAME OVER",
  shotdown: "🚀 Shot down!",
  glitch: "📺 Glitched out!",
  bricks: "🧱 Busted!",
};
/** When each variant's sound starts, as a fraction of its exit. */
const IMPACT: Record<string, number> = { rejected: 0.12, shatter: 0.15, trapdoor: 0.15 };
/** Exits with more beats get more time. */
const EXIT_LENGTH: Record<string, number> = {
  anvil: 1.2,
  abducted: 1.5,
  sniped: 1.5,
  guillotine: 1.3,
  dynamite: 1.6,
  uppercut: 1.6,
  freeze: 1.5,
  fireball: 1.4,
  groundpound: 1.3,
  gameover: 1.5,
  shotdown: 1.5,
  glitch: 1.3,
  bricks: 1.7,
};
/** Cartoon violence, and the family-friendly exits shown instead when it's off. */
/** Fighting-game finishers: a health bar and FINISH IT! before, a K.O. after. */
const FINISHERS = new Set(["uppercut", "freeze", "fireball", "groundpound"]);
const VIOLENT_EXITS = new Set(["sniped", "guillotine", "dynamite", ...FINISHERS]);
const TAME_EXITS = [
  "burn",
  "shatter",
  "rejected",
  "projector",
  "trapdoor",
  "anvil",
  "abducted",
  "gameover",
  "shotdown",
  "glitch",
  "bricks",
];

/** The exit this viewer sees. Swaps are keyed on the spin, so they match across screens. */
function exitFor(variant: string, spinId: number, violence: boolean) {
  if (violence || !VIOLENT_EXITS.has(variant)) return variant;
  return TAME_EXITS[spinId % TAME_EXITS.length];
}
const BANNER_LINGER_MS = 1400;

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const easeOutQuart = (t: number) => 1 - (1 - t) ** 4;
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;

const INTENSITIES: { value: Intensity; label: string }[] = [
  { value: "chill", label: "Chill" },
  { value: "normal", label: "Normal" },
  { value: "hollywood", label: "Hollywood" },
];

/**
 * The server decides each elimination; every connected screen receives the same event
 * and plays the same show, scaled to each viewer's intensity setting:
 * (countdown) → (face-off) → spin, with ticks and fake-outs → exit → close the gap → (reveal).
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
  const settings = useShowSettings();
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const [rotation, setRotation] = useState(0);
  const [blur, setBlur] = useState(0);
  const [anim, setAnim] = useState<Anim | null>(null);
  /**
   * The movie we just threw out. Hidden from the wheel until the refreshed nominee list
   * (which no longer has it) arrives, so it doesn't flash back in.
   */
  const [lastEjected, setLastEjected] = useState<number | null>(null);
  const [banner, setBanner] = useState<{ title: string; sub: string; ko?: boolean } | null>(null);
  /** The arcade lead-up to a finisher: the loser's health bar draining, then FINISH IT! */
  const [fight, setFight] = useState<{ name: string; hp: number } | "finish" | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [kick, setKick] = useState(0);
  const [shake, setShake] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef(new Set<number>());
  const rotationRef = useRef(0);

  // ── A cancellable, skippable sequence ──
  const showId = useRef(0);
  const skipping = useRef(false);
  const pending = useRef(new Set<() => void>());
  const frame = useRef<number | undefined>(undefined);

  const flush = () => {
    const resolvers = [...pending.current];
    pending.current.clear();
    resolvers.forEach((r) => r());
  };
  /** Stop whatever is playing (a new event arrived, or we unmounted). */
  const cancel = () => {
    showId.current++;
    if (frame.current) cancelAnimationFrame(frame.current);
    flush();
  };
  /** Fast-forward the current show to its result. */
  const skip = () => {
    skipping.current = true;
    flush();
  };
  const alive = (id: number) => showId.current === id;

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

  /** Effects only while the show is playing normally, not while skipping. */
  const fx = (f: () => void) => {
    if (!skipping.current) f();
  };

  async function play(e: SpinEvent) {
    if (seen.current.has(e.spinId)) return;
    seen.current.add(e.spinId);

    const lineup = e.wheel.map((id) => byId.get(id));
    const k = e.wheel.indexOf(e.eliminatedMovieId);
    if (lineup.some((m) => !m) || k < 0) {
      router.refresh(); // our copy is stale; just catch up
      return;
    }
    cancel();
    const id = showId.current;
    skipping.current = false;

    const movies = lineup as WheelMovie[];
    const n = movies.length;
    const loser = byId.get(e.eliminatedMovieId)!;
    const I = TIMING[effectiveIntensity(settingsRef.current)];
    const variant = exitFor(e.variant, e.spinId, settingsRef.current.violence);
    const exitMs = I.exit * (EXIT_LENGTH[variant] ?? 1);

    setLastEjected(null);
    setBanner(null);
    setFight(null);
    setOverlay(null);
    setBlur(0);
    setAnim({
      lineup: movies,
      ejectedId: e.eliminatedMovieId,
      variant,
      round: e.round,
      phase: "spin",
      progress: 0,
    });

    // 1. Pre-show: film-leader countdown before the first spin of the night.
    if (I.countdown && e.round === 1) {
      for (const c of [3, 2, 1]) {
        setOverlay({ kind: "countdown", n: c });
        fx(() => sfx.beep());
        if (!(await wait(id, 850))) return;
      }
      fx(() => sfx.beep(true));
      setOverlay(null);
    }

    // 2. Final two: face-off.
    if (I.faceOff && n === 2) {
      setOverlay({ kind: "faceoff", a: movies[0], b: movies[1] });
      for (let t = 0; t < I.faceOff; t += 1000) {
        fx(() => sfx.heartbeat());
        if (!(await wait(id, Math.min(1000, I.faceOff - t)))) return;
      }
      setOverlay(null);
    }

    // 3. Spin: land the chosen slice under the pointer (top), after several full turns.
    const slice = 360 / n;
    const jitter = (Math.random() - 0.5) * slice * 0.6;
    const start = rotationRef.current;
    const delta = (((-(k * slice + slice / 2 + jitter) - start) % 360) + 360) % 360;
    const target = start + 5 * 360 + delta;
    // Fake-out: crawl to a stop just inside the neighbouring slice, hold… then creep over.
    const fakeOut = n > 2 && Math.random() < I.fakeOut;
    const pointerAt = k * slice + slice / 2 + jitter; // wheel angle under the pointer at the end
    const stopShort = target - ((k + 1) * slice + slice * 0.22 - pointerAt);

    let lastTick = Math.floor(start / slice);
    let lastR = start;
    const turn = (r: number) => {
      setRotation(r);
      const tickIdx = Math.floor(r / slice);
      if (tickIdx !== lastTick) {
        lastTick = tickIdx;
        fx(() => sfx.tick());
        setKick((x) => x + 1);
      }
      setBlur(Math.min(4, Math.abs(r - lastR) / 10));
      lastR = r;
    };

    fx(() => sfx.whoosh());
    const firstLeg = fakeOut ? stopShort : target;
    if (!(await tween(id, I.spin, (p) => turn(start + (firstLeg - start) * easeOutQuart(p)))))
      return;
    if (fakeOut) {
      setBlur(0);
      if (!(await wait(id, 650))) return;
      if (
        !(await tween(id, 1200, (p) => turn(stopShort + (target - stopShort) * easeInOutSine(p))))
      )
        return;
    }
    setBlur(0);

    // 4. The exit, with a shout-out. Finishers get the arcade lead-up first.
    const finisher = FINISHERS.has(variant);
    if (finisher && I.finishIntro && !skipping.current) {
      const hit = (I.finishIntro * 0.6) / 3;
      for (let h = 0; h < 3; h++) {
        fx(() => sfx.punch());
        if (I.shake) setShake((x) => x + 1);
        const ok = await tween(id, hit * 0.4, (p) =>
          setFight({ name: loser.title, hp: 1 - (h + easeInOut(p)) / 3 }),
        );
        if (!ok || !(await wait(id, hit * 0.6))) return;
      }
      setFight("finish");
      fx(() => sfx.finishIt());
      if (!(await wait(id, I.finishIntro * 0.4))) return;
    }
    setFight(null);
    setBanner({
      title: `${EXIT_LINES[variant] ?? "💥 Out!"} ${loser.title}`,
      sub: `RIP, ${loser.nominatedBy}'s pick`,
    });
    const impact = (IMPACT[variant] ?? 0) * exitMs;
    fx(() => {
      const sound = sfx[variant as keyof typeof sfx] as ((seconds: number) => void) | undefined;
      window.setTimeout(() => {
        if (!alive(id) || skipping.current) return;
        sound?.(exitMs / 1000);
        if (I.shake) setShake((x) => x + 1);
      }, impact);
    });
    if (
      !(await tween(id, exitMs, (p) => setAnim((a) => a && { ...a, phase: "eject", progress: p })))
    )
      return;
    if (finisher) {
      setBanner((b) => b && { ...b, ko: true });
      fx(() => sfx.ko());
    }

    // 5. Close the gap. Counter-rotating by the shrinking slice's drift keeps it under the pointer.
    const centerAt = (w: number) => (360 * (k + w / 2)) / (n - 1 + w);
    const finalRotation = target + centerAt(1) - centerAt(0);
    if (
      !(await tween(id, I.close, (p) => {
        const w = 1 - easeInOut(p);
        setAnim((a) => a && { ...a, phase: "close", progress: p });
        setRotation(target + centerAt(1) - centerAt(w));
      }))
    )
      return;
    rotationRef.current = finalRotation;
    setRotation(finalRotation);
    setLastEjected(e.eliminatedMovieId);
    setAnim(null);
    router.refresh();

    // 6. One left: the winner's reveal.
    if (n === 2) {
      const winner = movies.find((m) => m.movieId !== e.eliminatedMovieId)!;
      if (I.drumroll && !skipping.current) {
        setBanner(null);
        setOverlay({ kind: "reveal", movie: winner, stage: "drumroll" });
        sfx.drumroll(I.drumroll);
        if (!(await wait(id, I.drumroll * 1000))) return;
      }
      setBanner(null);
      setOverlay({ kind: "reveal", movie: winner, stage: "reveal" });
      fx(() => sfx.fanfare());
    } else {
      if (!(await wait(id, BANNER_LINGER_MS))) return;
      setBanner(null);
    }
    skipping.current = false;
  }

  useEffect(() => {
    // Audio may only start after a gesture; any click or key on the page counts.
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connected = useCycleEvents(cycleId, (e) => {
    if (e.type === "spin") {
      void play(e);
    } else {
      setLastEjected(null);
      setOverlay(null);
      router.refresh();
    }
  });

  async function act(action: () => Promise<SpinResult | { error?: string }>) {
    setError(null);
    setBusy(true);
    try {
      const out = await action();
      if (out.error) setError(out.error);
      // If the live connection is down, animate from our own result.
      if ("event" in out && out.event) void play(out.event);
      else if (!out.error) setLastEjected(null);
    } finally {
      setBusy(false);
    }
  }

  function objection(movie: WheelMovie) {
    unlockAudio();
    sfx.scratch();
    window.setTimeout(() => sfx.stamp(), 250);
    setOverlay({ kind: "objection", movie });
    window.setTimeout(() => router.push("/night/lock?objection=1"), 1600);
  }

  const animating = anim !== null || (overlay !== null && overlay.kind !== "reveal");
  const onWheel = remaining.filter((m) => m.movieId !== lastEjected);
  const winner = !anim && onWheel.length === 1 && log.length > 0 ? onWheel[0] : null;
  const canSpin = !locked && !animating && !busy && onWheel.length >= 2;
  const reduced = effectiveIntensity(settings) !== settings.intensity;
  // The server answers before the wheel stops: don't spoil the result in the log.
  const shownLog = anim ? log.filter((l) => l.round < anim.round) : log;

  return (
    <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_280px]">
      <div className="flex flex-col items-center">
        <div key={shake} className={`relative mt-4 ${shake ? "stage-shake" : ""}`}>
          <MarqueeRing spinning={anim?.phase === "spin"} />
          {/* Pointer */}
          <div
            key={kick}
            className={`absolute left-1/2 top-[-14px] z-10 -translate-x-1/2 border-x-[14px] border-t-[24px] border-x-transparent border-t-gold drop-shadow ${kick ? "pointer-kick" : ""}`}
          />
          {anim ? (
            <Wheel
              movies={anim.lineup}
              rotation={rotation}
              blur={blur}
              ejecting={
                anim.phase === "eject"
                  ? { movieId: anim.ejectedId, progress: anim.progress, variant: anim.variant }
                  : null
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
            <Wheel movies={onWheel} rotation={rotation} />
          )}
          {fight && fight !== "finish" && (
            <div className="pointer-events-none absolute inset-x-0 top-[4%] flex justify-center">
              <div className="w-[80%] max-w-md">
                <p className="truncate font-display text-2xl tracking-widest drop-shadow-[0_2px_2px_#000]">
                  {fight.name}
                </p>
                <div className="h-5 rounded-sm border-2 border-gold bg-black/85 p-0.5">
                  <div
                    className="h-full rounded-[1px] bg-gradient-to-r from-marquee to-[#ffb020]"
                    style={{ width: `${fight.hp * 100}%` }}
                  />
                </div>
              </div>
            </div>
          )}
          {fight === "finish" && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-full bg-black/55">
              <span className="slam-in">
                <span className="flash-text block -rotate-6 font-display text-7xl tracking-widest text-marquee drop-shadow-[0_0_20px_rgba(232,54,79,0.8)] sm:text-8xl">
                  FINISH IT!
                </span>
              </span>
            </div>
          )}
          {banner?.ko && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="slam-in font-display text-[8rem] leading-none tracking-wider text-gold [-webkit-text-stroke:4px_#6b1020] drop-shadow-[0_0_30px_rgba(245,196,81,0.7)] sm:text-[10rem]">
                K.O.
              </span>
            </div>
          )}
          {banner && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[6%] flex justify-center">
              <div className="slam-in rounded-xl bg-black/85 px-6 py-3 text-center [rotate:8deg]">
                <p className="font-display text-4xl tracking-wide text-marquee">{banner.title}</p>
                <p className="text-sm text-muted">{banner.sub}</p>
              </div>
            </div>
          )}
        </div>

        {winner ? (
          <div className="mt-10 flex items-center gap-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={posterUrl(winner.posterPath, "w185") ?? "/poster-missing.svg"}
              alt=""
              className="aspect-[2/3] w-24 rounded-lg object-cover shadow-lg shadow-black"
            />
            <div>
              <p className="text-sm uppercase tracking-widest text-gold">The wheel has chosen</p>
              <p className="font-display text-4xl tracking-wide sm:text-5xl">{winner.title}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/night/lock" className="btn-primary">
                  Lock it in →
                </Link>
                <button
                  className="btn-ghost border-marquee text-marquee hover:bg-marquee/10"
                  onClick={() => objection(winner)}
                >
                  🚨 OBJECTION!
                </button>
              </div>
            </div>
          </div>
        ) : animating ? (
          <button className="btn-ghost mt-10 px-6" onClick={skip}>
            Skip to the result ⏭
          </button>
        ) : (
          <button
            className="btn-primary mt-10 px-10 py-3 font-display text-3xl tracking-widest"
            disabled={!canSpin}
            onClick={() => {
              unlockAudio();
              void act(() => spin(cycleId));
            }}
          >
            SPIN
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

      <aside className="min-w-0 space-y-4 text-sm">
        {/* The round so far */}
        <section className="card overflow-hidden">
          <header className="flex items-baseline justify-between px-4 pt-3">
            <h2 className="font-display text-xl tracking-wider text-gold">Knocked out</h2>
            <span className="text-xs text-muted">
              {shownLog.length} of {Math.max(nominees.length - 1, 0)}
            </span>
          </header>
          {shownLog.length === 0 ? (
            <p className="px-4 pb-3 pt-1 text-muted">Nobody yet. Give it a spin.</p>
          ) : (
            <ol className="px-2 pb-2 pt-1">
              {shownLog.map((l) => (
                <li key={l.id} className="flex items-center gap-3 rounded-md px-2 py-1.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-2 text-[11px] font-semibold tabular-nums text-muted">
                    {l.round}
                  </span>
                  <span
                    className="min-w-0 truncate text-muted line-through decoration-marquee/60"
                    title={l.title}
                  >
                    {l.title}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="flex items-center gap-2 border-t border-border px-4 py-2 text-xs text-muted">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${connected ? "bg-emerald-400" : "bg-muted"}`}
            />
            {connected ? "Live: everyone sees the same spin" : "Offline: only you see your spins"}
          </p>
        </section>

        {/* Bending the rules */}
        <section className="card space-y-3 p-4">
          <header>
            <h2 className="font-display text-xl tracking-wider text-gold">House rules</h2>
            <p className="text-xs text-muted">The wheel suggests. You decide.</p>
          </header>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: "Undo", icon: "↩", run: () => act(() => undoSpin(cycleId)) },
              { label: "Re-spin", icon: "↻", run: () => act(() => respin(cycleId)) },
              {
                label: "Reset",
                icon: "⟲",
                run: () => {
                  if (window.confirm("Put every movie back on the wheel and reopen nominations?")) {
                    void act(() => resetSpinner(cycleId));
                  }
                },
              },
            ].map((b) => (
              <button
                key={b.label}
                className="btn-ghost flex-col gap-0.5 px-1 py-2 text-xs"
                disabled={locked || animating || busy || log.length === 0}
                onClick={b.run}
              >
                <span aria-hidden className="text-base leading-none">
                  {b.icon}
                </span>
                {b.label}
              </button>
            ))}
          </div>
          <Link href="/night/lock" className="block text-xs text-gold hover:underline">
            Skip the wheel and pick →
          </Link>
        </section>

        {/* This viewer's own settings */}
        <section className="card space-y-3 p-4">
          <header className="flex items-baseline justify-between">
            <h2 className="font-display text-xl tracking-wider text-gold">Your show</h2>
            <span className="text-xs text-muted">Just for you</span>
          </header>
          <div
            role="radiogroup"
            aria-label="Intensity"
            className="grid grid-cols-3 gap-1 rounded-lg bg-surface-2 p-1"
          >
            {INTENSITIES.map((o) => (
              <button
                key={o.value}
                role="radio"
                aria-checked={settings.intensity === o.value}
                onClick={() => updateShowSettings({ intensity: o.value })}
                className={`rounded-md py-1.5 text-xs transition ${
                  settings.intensity === o.value
                    ? "bg-gold font-semibold text-black"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {reduced && (
            <p className="text-xs text-muted">
              Your device asks for reduced motion, so it&apos;s Chill.
            </p>
          )}
          <Toggle
            label="Sound"
            on={!settings.muted}
            onChange={(on) => {
              unlockAudio();
              updateShowSettings({ muted: !on });
            }}
          />
          <Toggle
            label="Violent exits"
            hint={
              settings.violence
                ? "Cartoon gore and arcade finishers"
                : "Swapped for family-friendly ones"
            }
            on={settings.violence}
            onChange={(on) => updateShowSettings({ violence: on })}
          />
        </section>
      </aside>

      {overlay?.kind === "countdown" && <Countdown n={overlay.n} />}
      {overlay?.kind === "faceoff" && <FaceOff a={overlay.a} b={overlay.b} />}
      {overlay?.kind === "objection" && <Objection movie={overlay.movie} />}
      {overlay?.kind === "reveal" && (
        <WinnerReveal
          movie={overlay.movie}
          stage={overlay.stage}
          curtains={TIMING[effectiveIntensity(settings)].curtains}
          onLock={() => router.push("/night/lock")}
          onObjection={() => objection(overlay.movie)}
          onClose={() => setOverlay(null)}
        />
      )}
    </div>
  );
}

/** A labelled on/off switch. */
function Toggle({
  label,
  hint,
  on,
  onChange,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex w-full items-center justify-between gap-3 text-left"
    >
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-gold" : "bg-surface-2 ring-1 ring-border"}`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full shadow transition-all ${on ? "left-[18px] bg-black" : "left-0.5 bg-muted"}`}
        />
      </span>
    </button>
  );
}
