"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { broadcast } from "@/lib/realtime";
import { advance, undoLastMatchup } from "@/lib/bracket";
import type { CycleEvent } from "@/lib/realtime-shared";

type MatchupEvent = Extract<CycleEvent, { type: "matchup" }>;
export type PickResult = { error?: string; event?: MatchupEvent };

const { cycles, matchups, nominations } = schema;

function refresh() {
  revalidatePath("/night", "layout");
  revalidatePath("/movies", "layout");
  revalidatePath("/");
}

async function lockHeadToHead(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  cycleId: number,
  groupId: number,
) {
  const [cycle] = await tx
    .select()
    .from(cycles)
    .where(and(eq(cycles.id, cycleId), eq(cycles.groupId, groupId)))
    .for("update");
  if (!cycle) return { error: "Round not found" };
  if (cycle.status !== "choosing" || cycle.selector !== "headToHead") {
    return { error: "This round isn't a head-to-head bracket" };
  }
  return { cycle };
}

/**
 * Tap a matchup's winner. First tap wins: if someone else already decided this matchup,
 * this one is ignored and every screen shows theirs.
 */
export async function pickWinner(
  cycleId: number,
  matchupId: number,
  movieId: number,
): Promise<PickResult> {
  const { user, group } = await requireMember();

  const result = await db.transaction(async (tx): Promise<PickResult> => {
    const locked = await lockHeadToHead(tx, cycleId, group.id);
    if (locked.error) return { error: locked.error };

    const [m] = await tx
      .select()
      .from(matchups)
      .where(and(eq(matchups.id, matchupId), eq(matchups.cycleId, cycleId)));
    if (!m) return { error: "Matchup not found" };
    if (m.winnerMovieId !== null) return { error: "Someone already picked this one" };
    if (movieId !== m.movieAId && movieId !== m.movieBId) return { error: "Not in this matchup" };
    const loser = movieId === m.movieAId ? m.movieBId! : m.movieAId;

    await tx
      .update(matchups)
      .set({ winnerMovieId: movieId, decidedBy: user.id, decidedAt: new Date() })
      .where(eq(matchups.id, m.id));
    await tx
      .update(nominations)
      .set({ eliminatedRound: m.round })
      .where(and(eq(nominations.cycleId, cycleId), eq(nominations.movieId, loser)));
    const champ = await advance(tx, cycleId);
    if (champ) {
      await tx.update(cycles).set({ suggestedMovieId: champ }).where(eq(cycles.id, cycleId));
    }
    return {
      event: {
        type: "matchup",
        cycleId,
        matchupId: m.id,
        winnerMovieId: movieId,
        loserMovieId: loser,
        champion: champ !== null,
        by: user.name,
      },
    };
  });

  if (result.event) {
    refresh();
    broadcast(result.event);
  }
  return result;
}

/** Take back the last matchup's result. */
export async function undoPick(cycleId: number): Promise<{ error?: string }> {
  const { user, group } = await requireMember();
  const error = await db.transaction(async (tx) => {
    const locked = await lockHeadToHead(tx, cycleId, group.id);
    if (locked.error) return locked.error;
    if (!(await undoLastMatchup(tx, cycleId))) return "Nothing to undo";
    await tx.update(cycles).set({ suggestedMovieId: null }).where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "undo", cycleId, by: user.name });
  return {};
}

// ── Live votes ─────────────────────────────────────────────────────────────

/** Load an undecided matchup of this round, for voting on. */
async function openMatchup(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  cycleId: number,
  matchupId: number,
) {
  const [m] = await tx
    .select()
    .from(matchups)
    .where(and(eq(matchups.id, matchupId), eq(matchups.cycleId, cycleId)));
  if (!m || m.movieBId === null) return { error: "Matchup not found" };
  if (m.winnerMovieId !== null) return { error: "This matchup is already decided" };
  return { m };
}

/** Vote for a movie in the current matchup. Voting again replaces your vote. */
export async function castVote(
  cycleId: number,
  matchupId: number,
  movieId: number,
): Promise<{ error?: string }> {
  const { user, group } = await requireMember();
  const error = await db.transaction(async (tx) => {
    const locked = await lockHeadToHead(tx, cycleId, group.id);
    if (!locked.cycle) return locked.error;
    if (!locked.cycle.liveVotes) return "Voting is off for this round";
    const open = await openMatchup(tx, cycleId, matchupId);
    if (!open.m) return open.error;
    if (movieId !== open.m.movieAId && movieId !== open.m.movieBId) return "Not in this matchup";
    await tx
      .insert(schema.matchupVotes)
      .values({ matchupId, userId: user.id, movieId })
      .onConflictDoUpdate({
        target: [schema.matchupVotes.matchupId, schema.matchupVotes.userId],
        set: { movieId, votedAt: new Date() },
      });
    return null;
  });
  if (error) return { error };
  broadcast({ type: "vote", cycleId, matchupId });
  return {};
}

/** Reveal the tally on the current matchup, for everyone. */
export async function showVotes(cycleId: number, matchupId: number): Promise<{ error?: string }> {
  const { group } = await requireMember();
  const error = await db.transaction(async (tx) => {
    const locked = await lockHeadToHead(tx, cycleId, group.id);
    if (locked.error) return locked.error;
    const open = await openMatchup(tx, cycleId, matchupId);
    if (open.error) return open.error;
    await tx.update(matchups).set({ votesShown: true }).where(eq(matchups.id, matchupId));
    return null;
  });
  if (error) return { error };
  broadcast({ type: "vote", cycleId, matchupId });
  return {};
}

/** Turn live votes on or off for this round. Off: tapping a poster picks the winner. */
export async function setLiveVotes(cycleId: number, on: boolean): Promise<{ error?: string }> {
  const { group } = await requireMember();
  const error = await db.transaction(async (tx) => {
    const locked = await lockHeadToHead(tx, cycleId, group.id);
    if (locked.error) return locked.error;
    await tx.update(cycles).set({ liveVotes: on }).where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "vote", cycleId, matchupId: null });
  return {};
}
