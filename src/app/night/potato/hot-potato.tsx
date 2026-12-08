"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCycleEvents } from "@/lib/use-cycle-events";
import type { CycleEvent } from "@/lib/realtime-shared";
import { FaceOff, Objection, WinnerReveal, type StageMovie } from "../spin/stage";
import { sfx, unlockAudio } from "../spin/sfx";
import { TIMING, effectiveIntensity, useShowSettings } from "../spin/show-settings";
import { ShowSettingsCard } from "../spin/show-settings-card";
import { HouseRules } from "../shared/house-rules";
import { KnockoutLog } from "../shared/knockout-log";
import { Champion } from "../shared/champion";
import { resetRound, spin, undoSpin, type SpinResult } from "../actions";
import { PotatoRing } from "./potato-ring";
import { hopDelays, hopPath, hopsOf } from "./path";

type SpinEvent = Extract<CycleEvent, { type: "spin" }>;
type Movie = StageMovie & { eliminatedRound: number | null };

/** Hop speed (slowest → fastest) and the most hops, by intensity. */
const PACE = {
  chill: { slow: 260, fast: 120, maxHops: 5 },
  normal: { slow: 520, fast: 130, maxHops: 99 },
  hollywood: { slow: 650, fast: 110, maxHops: 99 },
};
const BOOM_MS = 1100;
const BANNER_MS = 1500;

type Show = {
  lineup: Movie[];
  at: number | null;
  hopMs: number;
  boom: number | null;
  round: number;
};

type Overlay =
  | { kind: "faceoff"; a: StageMovie; b: StageMovie }
  | { kind: "reveal"; movie: StageMovie; stage: "drumroll" | "reveal" }
  | { kind: "objection"; movie: StageMovie };

/**
 * Hot potato: the nominees sit in a circle and a lit bomb hops between them, faster and
 * faster, until it blows. The server decides who's out (each round is stored as a spin);
 * every screen plays the same hops.
 */
export function HotPotato({
  cycleId,
  nominees,
  log,
}: {
  cycleId: number;
  nominees: Movie[];
  log: { id: number; round: number; title: string }[];
}) {
  const router = useRouter();
  const byId = new Map(nominees.map((n) => [n.movieId, n]));
  const remaining = nominees.filter((n) => n.eliminatedRound === null);
  const settings = useShowSettings();
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const [show, setShow] = useState<Show | null>(null);
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [shake, setShake] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef(new Set<number>());

  // A cancellable, skippable sequence, like the spinner's.
  const showId = useRef(0);
  const skipping = useRef(false);
  const pending = useRef(new Set<() => void>());
  const flush = () => {
    const all = [...pending.current];
    pending.current.clear();
    all.forEach((r) => r());
  };
  const cancel = () => {
    showId.current++;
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
  const fx = (f: () => void) => {
    if (!skipping.current) f();
  };
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function play(e: SpinEvent) {
    if (seen.current.has(e.spinId)) return;
    seen.current.add(e.spinId);
    const lineup = e.wheel.map((id) => byId.get(id));
    const k = e.wheel.indexOf(e.eliminatedMovieId);
    if (lineup.some((m) => !m) || k < 0) {
      router.refresh();
      return;
    }
    cancel();
    const id = showId.current;
    skipping.current = false;
    const movies = lineup as Movie[];
    const loser = movies[k];
    const intensity = effectiveIntensity(settingsRef.current);
    const I = TIMING[intensity];
    const pace = PACE[intensity];
    setBanner(null);
    setOverlay(null);

    // Final two: face-off first.
    if (I.faceOff && movies.length === 2) {
      setOverlay({ kind: "faceoff", a: movies[0], b: movies[1] });
      fx(() => sfx.heartbeat());
      if (!(await wait(id, I.faceOff))) return;
      setOverlay(null);
    }

    // The fuse hops, faster and faster.
    const hops = Math.min(hopsOf(e.variant), pace.maxHops);
    const path = hopPath(movies.length, k, hops, e.spinId);
    const delays = hopDelays(path.length, pace.slow, pace.fast);
    setShow({ lineup: movies, at: path[0], hopMs: 0, boom: null, round: e.round });
    for (let i = 1; i < path.length; i++) {
      if (!(await wait(id, delays[i - 1]))) return;
      const hopMs = Math.round(delays[i] * 0.7);
      setShow((s) => s && { ...s, at: path[i], hopMs });
      fx(() => sfx.tick());
    }
    if (!(await wait(id, delays[delays.length - 1]))) return;

    // BOOM.
    setShow((s) => s && { ...s, at: null, boom: k });
    fx(() => {
      sfx.dynamite();
      if (I.shake) setShake((x) => x + 1);
    });
    setBanner({ title: `💥 KABOOM! ${loser.title}`, sub: `RIP, ${loser.nominatedBy}'s pick` });
    if (!(await wait(id, BOOM_MS))) return;
    setShow(null);
    router.refresh();

    // One left: the reveal.
    if (movies.length === 2) {
      const winner = movies[1 - k];
      setBanner(null);
      if (I.drumroll && !skipping.current) {
        setOverlay({ kind: "reveal", movie: winner, stage: "drumroll" });
        sfx.drumroll(I.drumroll);
        if (!(await wait(id, I.drumroll * 1000))) return;
      }
      setOverlay({ kind: "reveal", movie: winner, stage: "reveal" });
      fx(() => sfx.fanfare());
    } else {
      if (!(await wait(id, BANNER_MS))) return;
      setBanner(null);
    }
    skipping.current = false;
  }

  const connected = useCycleEvents(cycleId, (e) => {
    if (e.type === "spin") void play(e);
    else {
      cancel();
      setShow(null);
      setBanner(null);
      setOverlay(null);
      router.refresh();
    }
  });

  async function act(run: () => Promise<SpinResult | { error?: string }>) {
    setError(null);
    setBusy(true);
    try {
      const out = await run();
      if (out.error) setError(out.error);
      if ("event" in out && out.event) void play(out.event);
    } finally {
      setBusy(false);
    }
  }

  function objection(movie: StageMovie) {
    unlockAudio();
    sfx.scratch();
    window.setTimeout(() => sfx.stamp(), 250);
    setOverlay({ kind: "objection", movie });
    window.setTimeout(() => router.push("/night/lock?objection=1"), 1600);
  }

  const playing = show !== null || (overlay !== null && overlay.kind !== "reveal");
  const winner = !show && remaining.length === 1 && log.length > 0 ? remaining[0] : null;
  // The server answers before the bomb blows: don't spoil it in the log.
  const shownLog = show ? log.filter((l) => l.round < show.round) : log;
  const ring = show ? show.lineup : remaining;

  return (
    <div className="mt-6 grid gap-10 sm:mt-8 lg:grid-cols-[1fr_280px]">
      <div className="flex flex-col items-center">
        {winner && !overlay ? (
          <Champion
            title="Last one standing"
            movie={winner}
            onObjection={() => objection(winner)}
            onReveal={() => setOverlay({ kind: "reveal", movie: winner, stage: "reveal" })}
          />
        ) : (
          <div key={shake} className={`w-full ${shake ? "stage-shake" : ""}`}>
            <PotatoRing
              movies={ring}
              at={show?.at ?? null}
              hopMs={show?.hopMs ?? 0}
              boom={show?.boom ?? null}
              center={
                banner ? (
                  <div className="slam-in">
                    <p className="font-display text-2xl leading-tight tracking-wide text-marquee sm:text-4xl">
                      {banner.title}
                    </p>
                    <p className="mt-1 text-xs text-muted sm:text-sm">{banner.sub}</p>
                  </div>
                ) : show ? (
                  <p className="font-display text-xl tracking-widest text-[#ff8a3d] sm:text-3xl">
                    Pass it on!
                  </p>
                ) : (
                  <p className="text-xs text-muted sm:text-sm">
                    {remaining.length >= 2
                      ? `${remaining.length} still in. Light the fuse.`
                      : "Need at least two nominees."}
                  </p>
                )
              }
            />
          </div>
        )}

        {!winner &&
          (playing ? (
            <button
              className="btn-ghost mt-6 px-6"
              onClick={() => {
                skipping.current = true;
                flush();
              }}
            >
              Skip to the result ⏭
            </button>
          ) : (
            <button
              className="btn-primary mt-6 px-8 py-3 font-display text-2xl tracking-widest"
              disabled={busy || remaining.length < 2}
              onClick={() => {
                unlockAudio();
                void act(() => spin(cycleId));
              }}
            >
              Light the fuse
            </button>
          ))}
        {error && <p className="mt-3 text-sm text-marquee">{error}</p>}
      </div>

      <aside className="min-w-0 space-y-4 text-sm">
        <KnockoutLog
          log={shownLog}
          total={nominees.length - 1}
          connected={connected}
          emptyText="Nobody yet. Light the fuse."
          liveText="Live: everyone sees the same fuse"
        />
        <HouseRules
          noun="the potato"
          canUndo={log.length > 0}
          disabled={busy || playing}
          onUndo={() => {
            seen.current.clear();
            void act(() => undoSpin(cycleId));
          }}
          onReset={() =>
            void act(async () => {
              const out = await resetRound(cycleId);
              if (!out.error) router.push("/night");
              return out;
            })
          }
        />
        <ShowSettingsCard />
      </aside>

      {overlay?.kind === "faceoff" && <FaceOff a={overlay.a} b={overlay.b} />}
      {overlay?.kind === "objection" && <Objection movie={overlay.movie} />}
      {overlay?.kind === "reveal" && (
        <WinnerReveal
          movie={overlay.movie}
          stage={overlay.stage}
          title="Last one standing"
          curtains={TIMING[effectiveIntensity(settings)].curtains}
          onLock={() => router.push("/night/lock")}
          onObjection={() => objection(overlay.movie)}
          onClose={() => setOverlay(null)}
        />
      )}
    </div>
  );
}
