"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { CycleEventSourceProvider } from "@/lib/use-cycle-events";
import type { SelectorId } from "@/lib/selectors";
import { PracticeBackendProvider, type GameBackend } from "../night/shared/game-backend";
import { Spinner } from "../night/spin/spinner";
import { TheRace } from "../night/race/the-race";
import { HotPotato } from "../night/potato/hot-potato";
import { PrizeDrop } from "../night/drop/prize-drop";
import { HeadToHead } from "../night/h2h/head-to-head";
import { MysteryPick } from "../night/mystery/mystery-pick";
import { PracticeRound, type PracticeState } from "./practice-round";
import type { SampleMovie } from "./sample";

/** Where a real game would take you next, said instead of going there. */
function leaving(href: string) {
  if (href.includes("objection")) {
    return "Objection! On a real night you'd now pick something else to watch.";
  }
  if (href.startsWith("/night/lock")) {
    return "On a real night this locks in the pick and the group gets ready to watch.";
  }
  return null;
}

/**
 * One game, played for real in the browser against sample nominees. Nothing is saved:
 * the round lives here, and Start over (or leaving the page) throws it away.
 */
export function PracticeGame({
  selector,
  lineup,
}: {
  selector: SelectorId;
  lineup: SampleMovie[];
}) {
  const [round] = useState(() => new PracticeRound(selector, lineup));
  const state = useSyncExternalStore(round.watch, round.getState, round.getState);
  /** Bumped to remount the game, closing whatever it had open (a reveal, an objection). */
  const [take, setTake] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  const backend = useMemo<GameBackend>(
    () => ({
      actions: round.actions,
      refresh: () => {},
      navigate: (href) => {
        const text = leaving(href);
        if (!text) return; // e.g. back to /night after Start over: the round is already fresh
        setNote(text);
        setTake((t) => t + 1);
      },
      demo: true,
    }),
    [round],
  );

  return (
    <PracticeBackendProvider value={backend}>
      <CycleEventSourceProvider value={round}>
        {note && (
          <div
            role="status"
            className="mt-6 flex items-start justify-between gap-3 rounded-lg border border-gold/40 bg-gold/10 px-4 py-3 text-sm"
          >
            <span>{note}</span>
            <button className="text-muted hover:text-foreground" onClick={() => setNote(null)}>
              Dismiss
            </button>
          </div>
        )}
        <Game key={take} round={round} state={state} />
      </CycleEventSourceProvider>
    </PracticeBackendProvider>
  );
}

function Game({ round, state }: { round: PracticeRound; state: PracticeState }) {
  const cycleId = round.cycleId;
  const nominees = state.movies;
  const log = state.spins.map((s) => ({
    id: s.id,
    round: s.round,
    title: nominees.find((m) => m.movieId === s.movieId)?.title ?? "",
  }));

  switch (round.selector) {
    case "wheel":
      return <Spinner cycleId={cycleId} nominees={nominees} log={log} locked={false} />;
    case "race":
      return <TheRace cycleId={cycleId} mode={state.raceMode} nominees={nominees} log={log} />;
    case "hotPotato":
      return <HotPotato cycleId={cycleId} nominees={nominees} log={log} />;
    case "prizeDrop":
      return <PrizeDrop cycleId={cycleId} nominees={nominees} log={log} />;
    case "headToHead":
      return (
        <HeadToHead
          cycleId={cycleId}
          matchups={state.matchups}
          liveVotes={state.liveVotes}
          votes={round.voteState()}
          movies={nominees}
        />
      );
    case "mystery":
      return (
        <MysteryPick
          cycleId={cycleId}
          doors={round.doorViews()}
          mode={state.mysteryMode}
          pick={state.pick}
          movies={nominees}
        />
      );
  }
}
