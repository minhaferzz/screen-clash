import { createContext, useContext } from "react";
import type { GameActions, GameBackend } from "../../src/app/night/shared/game-backend";

export type { GameActions, GameBackend };

const PracticeContext = createContext<GameBackend | null>(null);

/** Browser-only shim for `game-backend` so server actions and `next/navigation` stay out of the demo bundle. */
export const PracticeBackendProvider = PracticeContext.Provider;

export function useGameBackend(): GameBackend {
  const practice = useContext(PracticeContext);
  if (!practice) {
    throw new Error("Static demo games must be rendered inside PracticeBackendProvider");
  }
  return practice;
}
