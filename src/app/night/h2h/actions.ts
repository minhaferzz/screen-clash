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
