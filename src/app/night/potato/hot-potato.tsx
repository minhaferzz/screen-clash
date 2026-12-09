"use client";

import { useGameBackend } from "../shared/game-backend";
import { useEffect, useRef, useState } from "react";
import { useCycleEvents } from "@/lib/use-cycle-events";
import type { CycleEvent } from "@/lib/realtime-shared";
import type { StageMovie } from "../spin/stage";
import { sfx, unlockAudio } from "../spin/sfx";
import { TIMING, effectiveIntensity, useShowSettings } from "../spin/show-settings";
import { Champion } from "../shared/champion";
import { ChanceAside } from "../shared/chance-aside";
import { StageOverlays, useStageOverlay } from "../shared/stage-overlays";
import type { SpinResult } from "../actions";
import { PotatoRing } from "./potato-ring";
import { hopDelays, hopPath, hopsOf } from "./path";
import { useSequence } from "../shared/use-sequence";
import { useCooldown } from "../shared/use-cooldown";
import { PlayControl } from "../shared/play-control";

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
  const { actions, refresh } = useGameBackend();
  const byId = new Map(nominees.map((n) => [n.movieId, n]));
  const remaining = nominees.filter((n) => n.eliminatedRound === null);
  const settings = useShowSettings();
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const [show, setShow] = useState<Show | null>(null);
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  const { overlay, setOverlay, objection } = useStageOverlay();
  const [shake, setShake] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef(new Set<number>());

  const seq = useSequence();
  const cool = useCooldown();
  const { wait, fx } = seq;
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  async function play(e: SpinEvent) {
    if (seen.current.has(e.spinId)) return;
    seen.current.add(e.spinId);
    const lineup = e.wheel.map((id) => byId.get(id));
    const k = e.wheel.indexOf(e.eliminatedMovieId);
    if (lineup.some((m) => !m) || k < 0) {
      refresh();
      return;
    }
    const id = seq.begin();
    cool.mark();
    const movies = lineup as Movie[];
    const loser = movies[k];
    const intensity = effectiveIntensity(settingsRef.current);
    const I = TIMING[intensity];
    const pace = PACE[intensity];
    setBanner(null);
    setOverlay(null);
    // Up front, so the board and the log don't give the result away during the face-off.
    setShow({ lineup: movies, at: null, hopMs: 0, boom: null, round: e.round });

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
    refresh();

    // One left: the reveal.
    if (movies.length === 2) {
      const winner = movies[1 - k];
      setBanner(null);
      if (I.drumroll && !seq.isSkipping()) {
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
    seq.end();
  }

  const connected = useCycleEvents(cycleId, (e) => {
    if (e.type === "spin") void play(e);
    else {
      // An undone round no longer counts toward the server's gap between rounds.
      if (e.type === "undo" || e.type === "reset") cool.clear();
      seq.cancel();
      setShow(null);
      setBanner(null);
      setOverlay(null);
      refresh();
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

  const playing = seq.running || (overlay !== null && overlay.kind !== "reveal");
  const waiting = busy ? "One moment…" : cool.left > 0 ? `Ready in ${cool.left}…` : null;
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

        {!winner && (
          <PlayControl
            playing={playing}
            waiting={waiting}
            label="Light the fuse"
            disabled={busy || remaining.length < 2}
            onPlay={() => void act(() => actions.spin(cycleId))}
            onSkip={seq.skip}
          />
        )}
        {error && <p className="mt-3 text-sm text-marquee">{error}</p>}
      </div>

      <ChanceAside
        cycleId={cycleId}
        noun="the potato"
        log={shownLog}
        total={nominees.length - 1}
        connected={connected}
        emptyText="Nobody yet. Light the fuse."
        liveText="Live: everyone sees the same fuse"
        disabled={busy || playing}
        act={(run) => void act(run)}
        onUndo={() => seen.current.clear()}
      />

      <StageOverlays
        overlay={overlay}
        title="Last one standing"
        curtains={TIMING[effectiveIntensity(settings)].curtains}
        onClose={() => setOverlay(null)}
        onObjection={objection}
      />
    </div>
  );
}
