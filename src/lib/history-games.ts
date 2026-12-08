import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { roundName } from "./bracket-shared";

const { matchups, matchupVotes, doors, movies, users } = schema;

/** A head-to-head matchup as the night page tells it. */
export type PlayedMatchup = {
  a: string;
  /** Null for a free pass */
  b: string | null;
  winner: string | null;
  decidedBy: string | null;
  /** Live votes for a and b, if someone tapped Show votes */
  votes: [number, number] | null;
};

/** How a game that keeps its own record got to the pick. Chance games use the spins. */
export type GameStory =
  | { kind: "bracket"; rounds: { name: string; matchups: PlayedMatchup[] }[] }
  | {
      kind: "doors";
      /** In the order they were opened */
      opened: { number: number; title: string; by: string | null }[];
      /** Doors nobody opened (the pick, in door-by-door) */
      closed: { number: number; title: string }[];
    }
  | null;

export async function getGameStory(cycle: {
  id: number;
  selector: string | null;
}): Promise<GameStory> {
  if (cycle.selector === "headToHead") return getBracketStory(cycle.id);
  if (cycle.selector === "mystery") return getDoorsStory(cycle.id);
  return null;
}

async function getBracketStory(cycleId: number): Promise<GameStory> {
  const rows = await db
    .select({
      id: matchups.id,
      round: matchups.round,
      aId: matchups.movieAId,
      bId: matchups.movieBId,
      winnerId: matchups.winnerMovieId,
      votesShown: matchups.votesShown,
      decidedBy: users.name,
    })
    .from(matchups)
    .leftJoin(users, eq(users.id, matchups.decidedBy))
    .where(eq(matchups.cycleId, cycleId))
    .orderBy(asc(matchups.round), asc(matchups.slot));
  if (!rows.length) return null;

  const movieIds = [...new Set(rows.flatMap((r) => [r.aId, r.bId].filter((x) => x !== null)))];
  const shown = rows.filter((r) => r.votesShown).map((r) => r.id);
  const [titles, votes] = await Promise.all([
    db
      .select({ id: movies.id, title: movies.title })
      .from(movies)
      .where(inArray(movies.id, movieIds)),
    shown.length
      ? db
          .select({ matchupId: matchupVotes.matchupId, movieId: matchupVotes.movieId })
          .from(matchupVotes)
          .where(inArray(matchupVotes.matchupId, shown))
      : Promise.resolve([]),
  ]);
  const title = (id: number | null) =>
    id === null ? null : (titles.find((t) => t.id === id)?.title ?? "?");
  const count = (matchupId: number, movieId: number | null) =>
    votes.filter((v) => v.matchupId === matchupId && v.movieId === movieId).length;

  // A finished bracket: its last round is the final.
  const total = Math.max(...rows.map((r) => r.round));
  const byRound = new Map<number, PlayedMatchup[]>();
  for (const r of rows) {
    const list = byRound.get(r.round) ?? [];
    list.push({
      a: title(r.aId)!,
      b: title(r.bId),
      winner: title(r.winnerId),
      decidedBy: r.bId === null ? null : r.decidedBy,
      votes: r.votesShown ? [count(r.id, r.aId), count(r.id, r.bId)] : null,
    });
    byRound.set(r.round, list);
  }
  return {
    kind: "bracket",
    rounds: [...byRound].map(([round, list]) => ({
      name: roundName(round, total),
      matchups: list,
    })),
  };
}

async function getDoorsStory(cycleId: number): Promise<GameStory> {
  const rows = await db
    .select({
      number: doors.number,
      title: movies.title,
      by: users.name,
      openedAt: doors.openedAt,
    })
    .from(doors)
    .innerJoin(movies, eq(movies.id, doors.movieId))
    .leftJoin(users, eq(users.id, doors.openedBy))
    .where(eq(doors.cycleId, cycleId))
    .orderBy(asc(doors.openedAt), asc(doors.number));
  if (!rows.length) return null;
  return {
    kind: "doors",
    opened: rows
      .filter((r) => r.openedAt)
      .map((r) => ({ number: r.number, title: r.title, by: r.by })),
    closed: rows.filter((r) => !r.openedAt).map((r) => ({ number: r.number, title: r.title })),
  };
}
