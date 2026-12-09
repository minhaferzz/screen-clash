import "server-only";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db, schema } from "@/db";
import type { Membership } from "./group";

export type VoteBannerInfo = {
  /** The round to listen to for live updates */
  cycleId: number;
  /** Set while there's a matchup this member hasn't voted on yet */
  ask: { a: string; b: string } | null;
};

/**
 * Whether to nudge this member to vote: a head-to-head round with live votes, a matchup
 * waiting, the tally still hidden, and no vote from them yet. Null when no head-to-head
 * round is being played.
 */
export async function getVoteBanner({ user, group }: Membership): Promise<VoteBannerInfo | null> {
  const cycle = await db.query.cycles.findFirst({
    where: and(eq(schema.cycles.groupId, group.id), eq(schema.cycles.status, "choosing")),
  });
  if (!cycle || cycle.selector !== "headToHead" || !cycle.liveVotes) return null;

  const { matchups, matchupVotes } = schema;
  const movieA = alias(schema.movies, "movie_a");
  const movieB = alias(schema.movies, "movie_b");
  const [m] = await db
    .select({ id: matchups.id, shown: matchups.votesShown, a: movieA.title, b: movieB.title })
    .from(matchups)
    .innerJoin(movieA, eq(movieA.id, matchups.movieAId))
    .innerJoin(movieB, eq(movieB.id, matchups.movieBId))
    .where(
      and(
        eq(matchups.cycleId, cycle.id),
        isNull(matchups.winnerMovieId),
        isNotNull(matchups.movieBId),
      ),
    )
    .orderBy(asc(matchups.round), asc(matchups.slot))
    .limit(1);
  if (!m || m.shown) return { cycleId: cycle.id, ask: null };

  const voted = await db.query.matchupVotes.findFirst({
    where: and(eq(matchupVotes.matchupId, m.id), eq(matchupVotes.userId, user.id)),
  });
  return { cycleId: cycle.id, ask: voted ? null : { a: m.a, b: m.b } };
}
