"use client";

import { createContext, useContext } from "react";
import { useRouter } from "next/navigation";
import { resetRound, respin, spin, undoSpin } from "../actions";
import { setRaceMode } from "../race/actions";
import { castVote, pickWinner, setLiveVotes, showVotes, undoPick } from "../h2h/actions";
import { openDoor, setMysteryMode, undoDoor } from "../mystery/actions";

/** Everything a game asks the server to do. */
const LIVE_ACTIONS = {
  spin,
  respin,
  undoSpin,
  resetRound,
  setRaceMode,
  pickWinner,
  undoPick,
  castVote,
  showVotes,
  setLiveVotes,
  openDoor,
  undoDoor,
  setMysteryMode,
};

export type GameActions = typeof LIVE_ACTIONS;

/**
 * Where a game sends its moves and how it moves on. On a real night that's the server
 * actions and the router; the practice games on /games swap in a stand-in that plays
 * the round in the browser and saves nothing.
 */
export type GameBackend = {
  actions: GameActions;
  /** Load the round again after a change */
  refresh: () => void;
  /** Leave the game, e.g. to /night/lock */
  navigate: (href: string) => void;
  /** A practice game: no real round behind it, so links into the night are hidden */
  demo: boolean;
};

const PracticeContext = createContext<GameBackend | null>(null);

/** Wrap a game in this to play it against a stand-in backend. */
export const PracticeBackendProvider = PracticeContext.Provider;

export function useGameBackend(): GameBackend {
  const router = useRouter();
  const practice = useContext(PracticeContext);
  return (
    practice ?? {
      actions: LIVE_ACTIONS,
      refresh: () => router.refresh(),
      navigate: (href) => router.push(href),
      demo: false,
    }
  );
}
