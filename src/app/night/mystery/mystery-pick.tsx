"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCycleEvents } from "@/lib/use-cycle-events";
import type { CycleEvent } from "@/lib/realtime-shared";
import { MYSTERY_MODES, type DoorView, type MysteryMode } from "@/lib/doors-shared";
import { Objection, WinnerReveal, type StageMovie } from "../spin/stage";
import { sfx, unlockAudio } from "../spin/sfx";
import { TIMING, effectiveIntensity, useShowSettings } from "../spin/show-settings";
import { ShowSettingsCard } from "../spin/show-settings-card";
import { HouseRules } from "../shared/house-rules";
import { Champion } from "../shared/champion";
import { resetRound } from "../actions";
import { openDoor, setMysteryMode, undoDoor } from "./actions";
import { Door, type DoorLook } from "./door";
import { ModePicker } from "../shared/mode-picker";

type DoorEvent = Extract<CycleEvent, { type: "door" }>;

/** Time for a door to swing open (and, in pick mode, the rest to follow) before the reveal. */
const SWING_MS = 1300;
const STAGGER_MS = 140;
const BANNER_MS = 2600;

type Overlay =
  | { kind: "reveal"; movie: StageMovie; stage: "drumroll" | "reveal" }
  | { kind: "objection"; movie: StageMovie };

/**
 * Mystery pick, played live: every nominee is behind a numbered door. In "pick" mode the
 * first door opened is the pick; in "knockout" mode each opened door is out until one is
 * left, and opening that last door is the reveal.
 */
export function MysteryPick({
  cycleId,
  doors,
  movies,
  mode,
  pick,
}: {
  cycleId: number;
  doors: DoorView[];
  movies: StageMovie[];
  mode: MysteryMode;
  /** The pick, once the doors have decided */
  pick: number | null;
}) {
  const router = useRouter();
  const byId = new Map(movies.map((m) => [m.movieId, m]));
  const settings = useShowSettings();
  const intensity = effectiveIntensity(settings);

  /** What's behind doors we've just seen opened, before the refreshed page arrives. */
  const [known, setKnown] = useState<Map<number, number>>(new Map());
  const [banner, setBanner] = useState<{ title: string; sub: string } | null>(null);
  /** Knockout: the last door has been opened on this screen. */
  const [lastOpen, setLastOpen] = useState(false);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  /** A reveal is on its way: don't spoil it with the champion panel. */
  const [holding, setHolding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef(new Set<string>());
  const timers = useRef<number[]>([]);
  const later = (ms: number, f: () => void) => {
    timers.current.push(window.setTimeout(f, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const over = pick !== null;
  const opened = doors.filter((d) => d.open).length;
  const closedLeft = doors.length - opened;
  const winner = pick !== null ? byId.get(pick) : undefined;
  const revealed = over && (mode === "pick" || lastOpen);

  function reveal(movie: StageMovie, afterMs: number) {
    const I = TIMING[intensity];
    setHolding(true);
    later(afterMs, () => {
      setHolding(false);
      if (I.drumroll) {
        setOverlay({ kind: "reveal", movie, stage: "drumroll" });
        sfx.drumroll(I.drumroll);
        later(I.drumroll * 1000, () => {
          setOverlay({ kind: "reveal", movie, stage: "reveal" });
          sfx.fanfare();
        });
      } else {
        setOverlay({ kind: "reveal", movie, stage: "reveal" });
        sfx.fanfare();
      }
    });
  }

  function show(e: DoorEvent) {
    const key = `${e.door}:${e.movieId}`;
    if (seen.current.has(key)) return;
    seen.current.add(key);
    setError(null);
    setKnown((k) => new Map(k).set(e.door, e.movieId));
    sfx.whoosh();
    router.refresh();
    const movie = byId.get(e.movieId);
    if (mode === "knockout" && movie) {
      later(500, () => sfx.stamp());
      setBanner({
        title: `Door ${e.door}: ${movie.title} is out`,
        sub: `${e.by} opened it · RIP, ${movie.nominatedBy}'s pick`,
      });
      later(BANNER_MS, () => setBanner(null));
    }
    if (mode === "pick" && e.done && movie) {
      setBanner({ title: `${e.by} opened door ${e.door}`, sub: "And behind it…" });
      reveal(movie, SWING_MS + doors.length * STAGGER_MS);
      later(SWING_MS + doors.length * STAGGER_MS, () => setBanner(null));
    }
  }

  const connected = useCycleEvents(cycleId, (e) => {
    if (e.type === "door") show(e);
    else {
      seen.current.clear();
      setKnown(new Map());
      setBanner(null);
      setLastOpen(false);
      setOverlay(null);
      setHolding(false);
      router.refresh();
    }
  });

  async function act(run: () => Promise<{ error?: string; event?: DoorEvent }>) {
    setError(null);
    setBusy(true);
    try {
      const out = await run();
      if (out.error) {
        setError(out.error);
        router.refresh();
      }
      if (out.event) show(out.event);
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

  function lookOf(d: DoorView, movieId: number | null): DoorLook {
    if (mode === "pick") {
      if (d.open || known.has(d.number)) return "winner";
      return over ? "out" : "closed";
    }
    if (d.open || known.has(d.number)) return "out";
    if (over && movieId === pick && lastOpen) return "winner";
    return "closed";
  }

  return (
    <div className="mt-6 space-y-8 sm:mt-8">
      {winner && revealed && !overlay && !holding ? (
        <Champion
          title="Behind the door"
          movie={winner}
          onObjection={() => objection(winner)}
          onReveal={() => setOverlay({ kind: "reveal", movie: winner, stage: "reveal" })}
        />
      ) : (
        <p className="mx-auto max-w-xl text-center text-sm text-muted">
          {over && mode === "knockout"
            ? "One door left. Open it to see what you're watching."
            : mode === "pick"
              ? "Call a door number on the call, then open it. Whatever's behind it is the pick."
              : `Open doors one at a time: each one is out, and the last door standing wins. ${closedLeft} doors left.`}
        </p>
      )}

      <div className="relative">
        {/* Wraps and centres, so a short last row sits in the middle. Three across on phones. */}
        <ul className="mx-auto flex max-w-4xl flex-wrap justify-center gap-3 sm:gap-5">
          {doors.map((d, i) => {
            const movieId = d.movieId ?? known.get(d.number) ?? null;
            const look = lookOf(d, movieId);
            return (
              <li key={d.number} className="w-[calc((100%-1.5rem)/3)] sm:w-36 md:w-40">
                <Door
                  number={d.number}
                  movie={movieId !== null ? (byId.get(movieId) ?? null) : null}
                  look={look}
                  openedBy={d.openedBy}
                  delayMs={mode === "pick" && over && !d.open ? (i + 1) * STAGGER_MS : 0}
                  disabled={busy || (over && !(mode === "knockout" && movieId === pick))}
                  onOpen={() => {
                    unlockAudio();
                    if (over && mode === "knockout" && winner) {
                      // The last door: this screen's own reveal.
                      setLastOpen(true);
                      sfx.whoosh();
                      reveal(winner, SWING_MS);
                      return;
                    }
                    if (
                      mode === "pick" &&
                      !window.confirm(`Open door ${d.number}? Whatever's behind it is the pick.`)
                    ) {
                      return;
                    }
                    void act(() => openDoor(cycleId, d.number));
                  }}
                />
              </li>
            );
          })}
        </ul>
        {banner && (
          <div className="pointer-events-none fixed inset-x-0 bottom-[10%] z-40 flex justify-center px-4">
            <div className="slam-in rounded-xl bg-black/90 px-6 py-3 text-center shadow-2xl [rotate:-3deg]">
              <p className="font-display text-3xl tracking-wide text-marquee sm:text-4xl">
                {banner.title}
              </p>
              <p className="text-sm text-muted">{banner.sub}</p>
            </div>
          </div>
        )}
      </div>
      {error && <p className="text-center text-sm text-marquee">{error}</p>}

      <div className="mx-auto grid max-w-4xl gap-6 md:grid-cols-2">
        <HouseRules
          noun="the doors"
          canUndo={opened > 0}
          disabled={busy}
          onUndo={() => {
            seen.current.clear();
            setKnown(new Map());
            setLastOpen(false);
            void act(() => undoDoor(cycleId));
          }}
          onReset={() =>
            void act(async () => {
              const out = await resetRound(cycleId);
              if (!out.error) router.push("/night");
              return out;
            })
          }
        >
          <ModePicker
            label="How the doors decide"
            modes={MYSTERY_MODES}
            mode={mode}
            locked={opened > 0}
            lockedHint="Undo back to no open doors to change it."
            onChange={(m) => void act(() => setMysteryMode(cycleId, m))}
          />
        </HouseRules>
        <div className="space-y-4">
          <ShowSettingsCard />
          <p className="flex items-center gap-2 px-1 text-xs text-muted">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${connected ? "bg-emerald-400" : "bg-muted"}`}
            />
            {connected ? "Live: everyone sees the same doors" : "Offline: refresh to catch up"}
          </p>
        </div>
      </div>

      {overlay?.kind === "objection" && <Objection movie={overlay.movie} />}
      {overlay?.kind === "reveal" && (
        <WinnerReveal
          movie={overlay.movie}
          stage={overlay.stage}
          title="Behind the door"
          curtains={TIMING[intensity].curtains}
          onLock={() => router.push("/night/lock")}
          onObjection={() => objection(overlay.movie)}
          onClose={() => setOverlay(null)}
        />
      )}
    </div>
  );
}
