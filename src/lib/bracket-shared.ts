/** Head-to-head bracket types and helpers shared by the server and the browser. */

export type BracketMatchup = {
  id: number;
  round: number;
  slot: number;
  a: number;
  /** Null for a free pass */
  b: number | null;
  winner: number | null;
  /** Who tapped the winner */
  decidedBy: string | null;
};

/** How many rounds a bracket has, from its round-1 matchups. */
export function roundCount(matchups: BracketMatchup[]) {
  const first = matchups.filter((m) => m.round === 1).length;
  return Math.max(1, Math.round(Math.log2(first * 2)));
}

/** "Final", "Semifinals", "Quarterfinals", or "Round 1". */
export function roundName(round: number, rounds: number) {
  const fromEnd = rounds - round;
  if (fromEnd === 0) return "Final";
  if (fromEnd === 1) return "Semifinals";
  if (fromEnd === 2) return "Quarterfinals";
  return `Round ${round}`;
}

/** The matchup to play next: the earliest one with two movies and no winner. */
export function nextMatchup(matchups: BracketMatchup[]) {
  return matchups.find((m) => m.b !== null && m.winner === null) ?? null;
}

/** The champion, once the final is decided. */
export function champion(matchups: BracketMatchup[]) {
  const rounds = roundCount(matchups);
  return matchups.find((m) => m.round === rounds && m.slot === 0)?.winner ?? null;
}

/** Live votes on the current matchup, as one viewer may see them. */
export type VoteState = {
  matchupId: number;
  /** How many have voted, out of how many members */
  count: number;
  members: number;
  /** This viewer's vote */
  mine: number | null;
  /** Votes per movie id; null until someone taps Show votes */
  tally: Record<number, number> | null;
};
