"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCycleEvents } from "@/lib/use-cycle-events";
import type { CycleEvent } from "@/lib/realtime-shared";
import {
  champion,
  nextMatchup,
  roundCount,
  roundName,
  type BracketMatchup,
  type VoteState,
} from "@/lib/bracket-shared";
import { FaceOff, Objection, WinnerReveal, type StageMovie } from "../spin/stage";
import { sfx, unlockAudio } from "../spin/sfx";
import { TIMING, effectiveIntensity, useShowSettings } from "../spin/show-settings";
import { ShowSettingsCard } from "../spin/show-settings-card";
import { resetRound } from "../actions";
import { castVote, pickWinner, setLiveVotes, showVotes, undoPick } from "./actions";
import { VotePanel } from "./vote-panel";
import { MatchupStage, type Decision } from "./matchup-stage";
import { BracketView } from "./bracket-view";
import { HouseRules, RuleSwitch } from "../shared/house-rules";
import { Champion } from "../shared/champion";

type MatchupEvent = Extract<CycleEvent, { type: "matchup" }>;

/** How long a decided matchup stays up before the next one slides in. */
const LINGER_MS = { chill: 900, normal: 2200, hollywood: 2800 };
/** The final's VS intro. */
const FINAL_INTRO_MS = 2600;

type Overlay =
  | { kind: "faceoff"; a: StageMovie; b: StageMovie }
  | { kind: "reveal"; movie: StageMovie; stage: "drumroll" | "reveal" }
  | { kind: "objection"; movie: StageMovie };

/**
 * Head to head, played live: everyone sees the same matchup, anyone taps the winner
 * (first tap wins), and the bracket fills in until one movie is left.
 */
export function HeadToHead({
  cycleId,
  matchups,
  movies,
  liveVotes,
  votes,
}: {
  cycleId: number;
  matchups: BracketMatchup[];
  movies: StageMovie[];
  liveVotes: boolean;
  /** Votes on the current matchup, while live votes are on */
  votes: VoteState | null;
}) {
  const router = useRouter();
  const byId = new Map(movies.map((m) => [m.movieId, m]));
  const settings = useShowSettings();
  const intensity = effectiveIntensity(settings);

  /** A decision being shown before moving on (ours or someone else's). */
  const [showing, setShowing] = useState<(Decision & { matchupId: number }) | null>(null);
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seen = useRef(new Set<number>());
  const introduced = useRef(new Set<number>());
  const timers = useRef<number[]>([]);
  const later = (ms: number, f: () => void) => {
    timers.current.push(window.setTimeout(f, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const rounds = roundCount(matchups);
  const current = showing
    ? (matchups.find((m) => m.id === showing.matchupId) ?? null)
    : nextMatchup(matchups);
  const champ = champion(matchups);
  const decidedCount = matchups.filter((m) => m.b !== null && m.winner !== null).length;

  // The final gets the full face-off intro, once per screen. Its timer belongs to the
  // effect, so a re-run (or React's dev double-run) can't leave the overlay stuck.
  useEffect(() => {
    if (!current || showing || current.round !== rounds || current.b === null) return;
    if (introduced.current.has(current.id) || intensity === "chill") return;
    const a = byId.get(current.a);
    const b = byId.get(current.b);
    if (!a || !b) return;
    const id = current.id;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a timed intro
    setOverlay({ kind: "faceoff", a, b });
    sfx.heartbeat();
    const t = window.setTimeout(() => {
      introduced.current.add(id);
      setOverlay((o) => (o?.kind === "faceoff" ? null : o));
    }, FINAL_INTRO_MS);
    return () => {
      window.clearTimeout(t);
      setOverlay((o) => (o?.kind === "faceoff" ? null : o));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, showing, rounds, intensity]);

  function show(e: MatchupEvent) {
    if (seen.current.has(e.matchupId)) return;
    seen.current.add(e.matchupId);
    setError(null);
    setOverlay((o) => (o?.kind === "faceoff" ? null : o));
    setShowing({ matchupId: e.matchupId, winner: e.winnerMovieId, by: e.by });
    sfx.punch();
    later(250, () => sfx.stamp());
    router.refresh();

    const linger = LINGER_MS[intensity];
    later(linger, () => {
      setShowing(null);
      const movie = byId.get(e.winnerMovieId);
      if (!e.champion || !movie) return;
      const I = TIMING[intensity];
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

  const connected = useCycleEvents(cycleId, (e) => {
    if (e.type === "matchup") show(e);
    else if (e.type === "vote") router.refresh();
    else {
      // An undo can reopen a matchup we've already shown; let it be decided again.
      seen.current.clear();
      setShowing(null);
      setOverlay(null);
      router.refresh();
    }
  });

  async function act(run: () => Promise<{ error?: string; event?: MatchupEvent }>) {
    setError(null);
    setBusy(true);
    try {
      const out = await run();
      if (out.error) {
        setError(out.error);
        router.refresh();
      }
      // If the live connection is down, show our own result.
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

  const a = current ? byId.get(current.a) : undefined;
  const b = current?.b ? byId.get(current.b) : undefined;
  const winner = !showing && champ ? byId.get(champ) : undefined;
  /** Votes apply to the matchup on screen (not one that's just been decided). */
  const voteHere = liveVotes && votes && current && votes.matchupId === current.id ? votes : null;
  const sameRound = current
    ? matchups.filter((m) => m.round === current.round && m.b !== null)
    : [];

  return (
    <div className="mt-6 space-y-8 sm:mt-8">
      {winner ? (
        <Champion
          title="The bracket has chosen"
          movie={winner}
          onObjection={() => objection(winner)}
          onReveal={() => setOverlay({ kind: "reveal", movie: winner, stage: "reveal" })}
        />
      ) : current && a && b ? (
        <MatchupStage
          key={current.id}
          heading={
            <>
              {roundName(current.round, rounds)}
              {sameRound.length > 1 &&
                ` · Matchup ${sameRound.findIndex((m) => m.id === current.id) + 1} of ${sameRound.length}`}
            </>
          }
          a={a}
          b={b}
          decision={showing}
          disabled={busy}
          voting={voteHere !== null}
          myVote={voteHere?.mine ?? null}
          onPick={(movieId) => {
            unlockAudio();
            if (voteHere) void act(() => castVote(cycleId, current.id, movieId));
            else void act(() => pickWinner(cycleId, current.id, movieId));
          }}
          footer={
            voteHere && (
              <VotePanel
                votes={voteHere}
                a={a}
                b={b}
                disabled={busy}
                onShow={() => void act(() => showVotes(cycleId, current.id))}
                onPick={(movieId) => {
                  unlockAudio();
                  void act(() => pickWinner(cycleId, current.id, movieId));
                }}
              />
            )
          }
        />
      ) : (
        <p className="text-center text-muted">Setting up the bracket…</p>
      )}
      {error && <p className="text-center text-sm text-marquee">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <BracketView
          matchups={matchups}
          movies={byId}
          currentId={showing ? null : (current?.id ?? null)}
        />
        <aside className="min-w-0 space-y-4 text-sm">
          <HouseRules
            noun="the bracket"
            canUndo={decidedCount > 0}
            disabled={busy || showing !== null}
            onUndo={() => {
              seen.current.clear();
              void act(() => undoPick(cycleId));
            }}
            onReset={() =>
              void act(async () => {
                const out = await resetRound(cycleId);
                if (!out.error) router.push("/night");
                return out;
              })
            }
          >
            <RuleSwitch
              label="Live votes"
              hint={
                liveVotes
                  ? "Everyone votes, then someone calls it"
                  : "Tapping a poster picks the winner"
              }
              on={liveVotes}
              disabled={busy || showing !== null}
              onChange={(on) => void act(() => setLiveVotes(cycleId, on))}
            />
          </HouseRules>
          <p className="flex items-center gap-2 px-1 text-xs text-muted">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${connected ? "bg-emerald-400" : "bg-muted"}`}
            />
            {connected ? "Live: everyone sees the same matchup" : "Offline: refresh to catch up"}
          </p>
          <ShowSettingsCard />
        </aside>
      </div>

      {overlay?.kind === "faceoff" && <FaceOff a={overlay.a} b={overlay.b} />}
      {overlay?.kind === "objection" && <Objection movie={overlay.movie} />}
      {overlay?.kind === "reveal" && (
        <WinnerReveal
          movie={overlay.movie}
          stage={overlay.stage}
          title="The bracket has chosen"
          curtains={TIMING[intensity].curtains}
          onLock={() => router.push("/night/lock")}
          onObjection={() => objection(overlay.movie)}
          onClose={() => setOverlay(null)}
        />
      )}
    </div>
  );
}
