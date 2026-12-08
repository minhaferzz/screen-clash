"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCycleEvents } from "@/lib/use-cycle-events";
import type { CycleEvent } from "@/lib/realtime-shared";
import { RACE_MODES, finalOrder, type RaceMode } from "@/lib/race-shared";
import type { StageMovie } from "../spin/stage";
import { sfx, unlockAudio } from "../spin/sfx";
import { TIMING, effectiveIntensity, useShowSettings } from "../spin/show-settings";
import { Champion } from "../shared/champion";
import { ChanceAside } from "../shared/chance-aside";
import { ModePicker } from "../shared/mode-picker";
import { StageOverlays, useStageOverlay } from "../shared/stage-overlays";
import { useSequence } from "../shared/use-sequence";
import { useCooldown } from "../shared/use-cooldown";
import { PlayControl } from "../shared/play-control";
import { spin, type SpinResult } from "../actions";
import { setRaceMode } from "./actions";
import { placesFor, raceFrames, type Frame } from "./path";
import { RaceTrack } from "./race-track";
import { StartingLights } from "./starting-lights";

type SpinEvent = Extract<CycleEvent, { type: "spin" }>;
type Movie = StageMovie & { eliminatedRound: number | null };

/** How long each move takes, by intensity. */
const STEP_MS = { chill: 220, normal: 480, hollywood: 560 };
const LIGHT_MS = 550;
const RESULT_MS = 2200;
const BANNER_MS = 1200;

type Show = {
  lineup: Movie[];
  frame: Frame | null;
  lights: number | null;
  places: number[] | null;
  out: number[];
  round: number;
};

/**
 * The race: the posters race in lanes, with bursts and stumbles. In heats, last place is
 * out each race; in one big race, the winner is the pick. The server decides the order
 * (each knockout is stored as a spin); every screen plays the same race.
 */
export function TheRace({
  cycleId,
  mode,
  nominees,
  log,
}: {
  cycleId: number;
  mode: RaceMode;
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
  const [stepMs, setStepMs] = useState(STEP_MS.normal);
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  const { overlay, setOverlay, objection } = useStageOverlay();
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
      router.refresh();
      return;
    }
    const id = seq.begin();
    cool.mark();
    const movies = lineup as Movie[];
    const order = finalOrder(e.variant);
    const places = placesFor(e.wheel, e.spinId, order ? { order } : { last: k });
    const winner = movies[places.indexOf(0)];
    const decided = order !== null || movies.length === 2;
    const intensity = effectiveIntensity(settingsRef.current);
    const I = TIMING[intensity];
    setBanner(null);
    setOverlay(null);
    setStepMs(0);
    // Up front, so the lanes and the log don't give the result away before the start.
    setShow({ lineup: movies, frame: null, lights: null, places: null, out: [], round: e.round });

    // Final two: face-off first.
    if (I.faceOff && movies.length === 2) {
      setOverlay({ kind: "faceoff", a: movies[0], b: movies[1] });
      fx(() => sfx.heartbeat());
      if (!(await wait(id, I.faceOff))) return;
      setOverlay(null);
    }

    // Starting lights.
    if (intensity !== "chill") {
      for (let lit = 1; lit <= 4; lit++) {
        setShow((s) => s && { ...s, lights: lit });
        fx(() => sfx.beep(lit === 4));
        if (!(await wait(id, LIGHT_MS))) return;
      }
    }

    // They're off.
    const frames = raceFrames(places, order ? "top" : "bottom", e.spinId);
    setStepMs(STEP_MS[intensity]);
    setShow((s) => s && { ...s, lights: null });
    for (const frame of frames.slice(1)) {
      setShow((s) => s && { ...s, frame });
      if (frame.moves.includes("burst")) fx(() => sfx.whoosh());
      if (!(await wait(id, STEP_MS[intensity]))) return;
    }

    // The result.
    const out = order ? movies.map((_, i) => i).filter((i) => places[i] !== 0) : [k];
    setShow((s) => s && { ...s, places, out });
    fx(() => sfx.stamp());
    if (order) {
      const second = movies[places.indexOf(1)];
      setBanner({ title: `${winner.title} wins!`, sub: `By a nose over ${second.title}` });
    } else {
      const loser = movies[k];
      setBanner({
        title: `${loser.title} finishes last`,
        sub: `Out of the race. Sorry, ${loser.nominatedBy}`,
      });
    }
    if (!(await wait(id, RESULT_MS))) return;
    setStepMs(0);
    setShow(null);
    router.refresh();

    // One left: the reveal.
    if (decided) {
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

  const playing = seq.running || (overlay !== null && overlay.kind !== "reveal");
  const waiting = busy ? "One moment…" : cool.left > 0 ? `Ready in ${cool.left}…` : null;
  const champ = !show && remaining.length === 1 && log.length > 0 ? remaining[0] : null;
  // The server answers before the race is run: don't spoil it in the log.
  const shownLog = show ? log.filter((l) => l.round < show.round) : log;

  return (
    <div className="mt-6 grid gap-10 sm:mt-8 lg:grid-cols-[1fr_280px]">
      <div className="flex flex-col items-center">
        {champ && !overlay ? (
          <Champion
            title="First past the post"
            movie={champ}
            onObjection={() => objection(champ)}
            onReveal={() => setOverlay({ kind: "reveal", movie: champ, stage: "reveal" })}
          />
        ) : (
          <>
            <div className="mb-4 flex min-h-16 flex-col items-center justify-center text-center">
              {show?.lights ? (
                <StartingLights lit={show.lights} />
              ) : banner ? (
                <div className="slam-in">
                  <p className="font-display text-2xl leading-tight tracking-wide text-marquee sm:text-4xl">
                    {banner.title}
                  </p>
                  <p className="mt-1 text-xs text-muted sm:text-sm">{banner.sub}</p>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  {show
                    ? "And they're off!"
                    : remaining.length < 2
                      ? "Need at least two nominees."
                      : mode === "final"
                        ? `${remaining.length} in the race. The winner is the pick.`
                        : `${remaining.length} still in. Last place is out.`}
                </p>
              )}
            </div>
            <RaceTrack
              movies={show ? show.lineup : remaining}
              pos={show?.frame?.pos ?? null}
              moves={show?.frame?.moves ?? null}
              stepMs={stepMs}
              places={show?.places ?? null}
              out={show?.out ?? []}
            />
          </>
        )}

        {!champ && (
          <PlayControl
            playing={playing}
            waiting={waiting}
            label={mode === "final" || remaining.length === 2 ? "Start the race" : "Run a heat"}
            disabled={busy || remaining.length < 2}
            onPlay={() => void act(() => spin(cycleId))}
            onSkip={seq.skip}
          />
        )}
        {error && <p className="mt-3 text-sm text-marquee">{error}</p>}
      </div>

      <ChanceAside
        cycleId={cycleId}
        noun="the race"
        log={shownLog}
        total={nominees.length - 1}
        connected={connected}
        emptyText="Nobody yet. Start the race."
        liveText="Live: everyone sees the same race"
        disabled={busy || playing}
        act={(run) => void act(run)}
        onUndo={() => seen.current.clear()}
        rules={
          <ModePicker
            label="How the race decides"
            modes={RACE_MODES}
            mode={mode}
            locked={log.length > 0}
            lockedHint="Undo back to the start to change it."
            onChange={(m) => void act(() => setRaceMode(cycleId, m))}
          />
        }
      />

      <StageOverlays
        overlay={overlay}
        title="First past the post"
        curtains={TIMING[effectiveIntensity(settings)].curtains}
        onClose={() => setOverlay(null)}
        onObjection={objection}
      />
    </div>
  );
}
