/** Shared between server and browser: event names and payload types. */

export const GROUP_ROOM = "group";
export const IO_GLOBAL = "__screenClashIO";
export const CYCLE_EVENT = "cycle";

export type CycleEvent =
  | {
      type: "spin";
      cycleId: number;
      spinId: number;
      round: number;
      eliminatedMovieId: number;
      /** Movie ids still on the wheel before this spin, in wheel order */
      wheel: number[];
      variant: string;
      by: string;
    }
  | {
      /** Head to head: someone tapped a matchup's winner */
      type: "matchup";
      cycleId: number;
      matchupId: number;
      winnerMovieId: number;
      loserMovieId: number;
      /** Set when this decided the final */
      champion: boolean;
      by: string;
    }
  | {
      /** Head to head: a vote came in, the tally was shown, or votes were switched on/off.
       *  Carries no tally: screens refresh to get what they're allowed to see. */
      type: "vote";
      cycleId: number;
      matchupId: number | null;
    }
  | {
      /** Mystery pick: someone opened a door */
      type: "door";
      cycleId: number;
      door: number;
      movieId: number;
      /** The game is over: the pick is known */
      done: boolean;
      by: string;
    }
  | { type: "undo"; cycleId: number; by: string }
  | { type: "reset"; cycleId: number; by: string }
  | { type: "nominations"; cycleId: number }
  | { type: "status"; cycleId: number; by: string };

export const AWARDS_EVENT = "awards";

/** Awards: anything changed (nominations, ballots, phase), or the live reveal moved. */
export type AwardsEvent = {
  eventId: number;
  type: "changed" | "reveal";
  /** For "reveal": the step everyone should be on now */
  step?: number;
};
