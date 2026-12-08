import "server-only";
import { randomInt } from "node:crypto";
import { and, asc, count, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { BracketMatchup, VoteState } from "./bracket-shared";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const { matchups, matchupVotes, nominations, users } = schema;

/**
 * Round 1 of a bracket for these movies, shuffled. With a number of movies that isn't a
 * power of two, some get a free pass (a matchup with no movie B) straight into round 2,
 * spread out so free passes rarely meet each other.
 */
export function layoutRoundOne(movieIds: number[]) {
  const shuffled = [...movieIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  let size = 2;
  while (size < shuffled.length) size *= 2;
  const slots = size / 2;
  const passes = size - shuffled.length;

  const out: { slot: number; a: number; b: number | null }[] = [];
  let next = 0;
  for (let slot = 0; slot < slots; slot++) {
    const isPass = Math.floor(((slot + 1) * passes) / slots) > Math.floor((slot * passes) / slots);
    const a = shuffled[next++];
    const b = isPass ? null : shuffled[next++];
    out.push({ slot, a, b });
  }
  return out;
}

/** Start a bracket for the round: round 1, free passes already through. */
export async function createBracket(tx: Tx, cycleId: number) {
  const noms = await tx
    .select({ movieId: nominations.movieId })
    .from(nominations)
    .where(eq(nominations.cycleId, cycleId));
  await tx.delete(matchups).where(eq(matchups.cycleId, cycleId));
  const now = new Date();
  await tx.insert(matchups).values(
    layoutRoundOne(noms.map((n) => n.movieId)).map((m) => ({
      cycleId,
      round: 1,
      slot: m.slot,
      movieAId: m.a,
      movieBId: m.b,
      // A free pass goes through on its own.
      winnerMovieId: m.b === null ? m.a : null,
      decidedAt: m.b === null ? now : null,
    })),
  );
  return advance(tx, cycleId);
}

/**
 * Create every matchup whose two feeders are now decided. Returns the champion's movie
 * id once the final is decided.
 */
export async function advance(tx: Tx, cycleId: number): Promise<number | null> {
  const rows = await tx
    .select()
    .from(matchups)
    .where(eq(matchups.cycleId, cycleId))
    .orderBy(asc(matchups.round), asc(matchups.slot));
  const at = new Map(rows.map((r) => [`${r.round}:${r.slot}`, r]));
  const firstRound = rows.filter((r) => r.round === 1).length;

  for (let round = 1, count = firstRound; count >= 1; round++, count /= 2) {
    if (count === 1) {
      return at.get(`${round}:0`)?.winnerMovieId ?? null;
    }
    for (let k = 0; k < count / 2; k++) {
      const left = at.get(`${round}:${2 * k}`);
      const right = at.get(`${round}:${2 * k + 1}`);
      if (!left?.winnerMovieId || !right?.winnerMovieId || at.has(`${round + 1}:${k}`)) continue;
      const [made] = await tx
        .insert(matchups)
        .values({
          cycleId,
          round: round + 1,
          slot: k,
          movieAId: left.winnerMovieId,
          movieBId: right.winnerMovieId,
        })
        .returning();
      at.set(`${round + 1}:${k}`, made);
    }
  }
  return null;
}

/** The bracket so far, for the page. */
export async function getBracket(cycleId: number): Promise<BracketMatchup[]> {
  return db
    .select({
      id: matchups.id,
      round: matchups.round,
      slot: matchups.slot,
      a: matchups.movieAId,
      b: matchups.movieBId,
      winner: matchups.winnerMovieId,
      decidedBy: users.name,
    })
    .from(matchups)
    .leftJoin(users, eq(users.id, matchups.decidedBy))
    .where(eq(matchups.cycleId, cycleId))
    .orderBy(asc(matchups.round), asc(matchups.slot));
}

/** Undo the most recent decision (free passes don't count). */
export async function undoLastMatchup(tx: Tx, cycleId: number) {
  const rows = await tx
    .select()
    .from(matchups)
    .where(eq(matchups.cycleId, cycleId))
    .orderBy(asc(matchups.decidedAt));
  const last = rows.filter((r) => r.decidedAt && r.movieBId !== null).at(-1);
  if (!last) return false;

  // The matchup it fed into can't have been decided yet (it would be the latest).
  await tx
    .delete(matchups)
    .where(
      and(
        eq(matchups.cycleId, cycleId),
        eq(matchups.round, last.round + 1),
        eq(matchups.slot, Math.floor(last.slot / 2)),
      ),
    );
  await tx
    .update(matchups)
    .set({ winnerMovieId: null, decidedAt: null, decidedBy: null })
    .where(eq(matchups.id, last.id));
  const loser = last.winnerMovieId === last.movieAId ? last.movieBId : last.movieAId;
  await tx
    .update(nominations)
    .set({ eliminatedRound: null })
    .where(and(eq(nominations.cycleId, cycleId), eq(nominations.movieId, loser!)));
  return true;
}

/** The live votes on a matchup, as this viewer may see them (the tally only once shown). */
export async function getVoteState(
  matchupId: number,
  userId: number,
  groupId: number,
): Promise<VoteState> {
  const [[m], votes, [{ members }]] = await Promise.all([
    db.select({ shown: matchups.votesShown }).from(matchups).where(eq(matchups.id, matchupId)),
    db
      .select({ userId: matchupVotes.userId, movieId: matchupVotes.movieId })
      .from(matchupVotes)
      .where(eq(matchupVotes.matchupId, matchupId)),
    db
      .select({ members: count() })
      .from(schema.groupMembers)
      .where(eq(schema.groupMembers.groupId, groupId)),
  ]);
  let tally: Record<number, number> | null = null;
  if (m?.shown) {
    tally = {};
    for (const v of votes) tally[v.movieId] = (tally[v.movieId] ?? 0) + 1;
  }
  return {
    matchupId,
    count: votes.length,
    members,
    mine: votes.find((v) => v.userId === userId)?.movieId ?? null,
    tally,
  };
}
