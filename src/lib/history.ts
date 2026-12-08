import "server-only";
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Membership } from "./group";
import { newestNightFirst } from "./cycles";

const { cycles, movies, nominations, reviews, attendance, users } = schema;

/** Rounds that have (or are about to have) a movie night: something is locked in. */
const HAS_NIGHT = or(eq(cycles.status, "scheduled"), eq(cycles.status, "watched"));

export type NightSummary = {
  cycleId: number;
  status: "scheduled" | "watched";
  /** The night's date; null while it's still being decided */
  watchDate: string | null;
  overrideReason: string | null;
  /** The game that picked it; null if it was just picked, or the pick overrode it */
  selector: string | null;
  movie: { id: number; title: string; year: number | null; posterPath: string | null };
  /** Who nominated the movie we watched; null when it was picked off the wheel */
  pickedBy: string | null;
  /** Hidden (null) until the viewer has rated it */
  avgRating: number | null;
  ratingCount: number;
  youRated: boolean;
};

/**
 * Every movie night for the group, newest first. A night's average rating is only
 * included once `viewerId` has rated it (or said they missed it), same as the night page.
 */
export async function getNights(groupId: number, viewerId: number): Promise<NightSummary[]> {
  const rows = await db
    .select({
      cycleId: cycles.id,
      status: cycles.status,
      watchDate: cycles.watchDate,
      overrideReason: cycles.overrideReason,
      selector: cycles.selector,
      movieId: movies.id,
      title: movies.title,
      year: movies.year,
      posterPath: movies.posterPath,
    })
    .from(cycles)
    .innerJoin(movies, eq(movies.id, cycles.winnerMovieId))
    .where(and(eq(cycles.groupId, groupId), HAS_NIGHT))
    .orderBy(...newestNightFirst);
  if (!rows.length) return [];

  const ids = rows.map((r) => r.cycleId);
  const [pickers, ratings, absences] = await Promise.all([
    db
      .select({ cycleId: nominations.cycleId, movieId: nominations.movieId, name: users.name })
      .from(nominations)
      .innerJoin(users, eq(users.id, nominations.userId))
      .where(inArray(nominations.cycleId, ids)),
    db
      .select({ cycleId: reviews.cycleId, rating: reviews.rating, userId: reviews.userId })
      .from(reviews)
      .where(inArray(reviews.cycleId, ids)),
    db
      .select({ cycleId: attendance.cycleId })
      .from(attendance)
      .where(
        and(
          inArray(attendance.cycleId, ids),
          eq(attendance.userId, viewerId),
          eq(attendance.present, false),
        ),
      ),
  ]);

  return rows.map((r) => {
    const picker = pickers.find((p) => p.cycleId === r.cycleId && p.movieId === r.movieId);
    const rs = ratings
      .filter((x) => x.cycleId === r.cycleId && x.rating !== null)
      .map((x) => x.rating!);
    const unlocked =
      ratings.some((x) => x.cycleId === r.cycleId && x.userId === viewerId && x.rating !== null) ||
      absences.some((a) => a.cycleId === r.cycleId);
    return {
      cycleId: r.cycleId,
      status: r.status as "scheduled" | "watched",
      watchDate: r.watchDate,
      overrideReason: r.overrideReason,
      selector: r.overrideReason ? null : r.selector,
      movie: { id: r.movieId, title: r.title, year: r.year, posterPath: r.posterPath },
      pickedBy: picker?.name ?? null,
      avgRating: unlocked && rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null,
      ratingCount: rs.length,
      youRated: unlocked,
    };
  });
}

export type ReviewView = {
  userId: number;
  name: string;
  avatarUrl: string | null;
  rating: number | null;
  notes: string | null;
  favPerson: string | null;
  favQuote: string | null;
  updatedAt: Date;
};

export type NightDetail = {
  cycle: typeof cycles.$inferSelect;
  pickedBy: string | null;
  mine: typeof reviews.$inferSelect | null;
  myAttendance: boolean | null;
  /** Everyone else's reviews — empty until you've reviewed or said you missed it */
  others: ReviewView[];
  othersHidden: boolean;
  /** How many others have reviewed, shown even while hidden */
  othersCount: number;
  avgRating: number | null;
  attendees: { userId: number; name: string; present: boolean }[];
  members: { id: number; name: string; avatarUrl: string | null }[];
  spins: { round: number; title: string }[];
  nominees: { title: string; by: string; eliminatedRound: number | null }[];
};

/**
 * One movie night, as the viewer is allowed to see it. Ratings stay hidden until you've
 * rated it yourself (or marked that you weren't there), so nobody's swayed.
 */
export async function getNight(
  membership: Membership,
  cycleId: number,
): Promise<NightDetail | null> {
  const { user, group } = membership;
  const cycle = await db.query.cycles.findFirst({
    where: and(eq(cycles.id, cycleId), eq(cycles.groupId, group.id), HAS_NIGHT),
  });
  if (!cycle?.winnerMovieId) return null;

  const [allReviews, att, members, spinRows, nomRows] = await Promise.all([
    db
      .select({
        id: reviews.id,
        userId: reviews.userId,
        name: users.name,
        avatarUrl: users.avatarUrl,
        rating: reviews.rating,
        notes: reviews.notes,
        favPersonId: reviews.favPersonId,
        favPerson: schema.people.name,
        favQuote: reviews.favQuote,
        updatedAt: reviews.updatedAt,
        createdAt: reviews.createdAt,
        cycleId: reviews.cycleId,
        movieId: reviews.movieId,
      })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.userId))
      .leftJoin(schema.people, eq(schema.people.id, reviews.favPersonId))
      .where(eq(reviews.cycleId, cycleId))
      .orderBy(asc(reviews.createdAt)),
    db
      .select({ userId: attendance.userId, present: attendance.present, name: users.name })
      .from(attendance)
      .innerJoin(users, eq(users.id, attendance.userId))
      .where(eq(attendance.cycleId, cycleId)),
    db
      .select({ id: users.id, name: users.name, avatarUrl: users.avatarUrl })
      .from(schema.groupMembers)
      .innerJoin(users, eq(users.id, schema.groupMembers.userId))
      .where(eq(schema.groupMembers.groupId, group.id))
      .orderBy(asc(users.name)),
    db
      .select({ round: schema.spins.round, title: movies.title })
      .from(schema.spins)
      .innerJoin(movies, eq(movies.id, schema.spins.eliminatedMovieId))
      .where(and(eq(schema.spins.cycleId, cycleId), eq(schema.spins.undone, false)))
      .orderBy(asc(schema.spins.round)),
    db
      .select({
        title: movies.title,
        by: users.name,
        movieId: nominations.movieId,
        eliminatedRound: nominations.eliminatedRound,
      })
      .from(nominations)
      .innerJoin(movies, eq(movies.id, nominations.movieId))
      .innerJoin(users, eq(users.id, nominations.userId))
      .where(eq(nominations.cycleId, cycleId))
      .orderBy(asc(nominations.id)),
  ]);

  const mineRow = allReviews.find((r) => r.userId === user.id) ?? null;
  const myAtt = att.find((a) => a.userId === user.id);
  const unlocked = mineRow?.rating != null || myAtt?.present === false;
  const othersAll = allReviews.filter((r) => r.userId !== user.id);
  const rated = allReviews.filter((r) => r.rating !== null).map((r) => r.rating!);

  return {
    cycle,
    pickedBy: nomRows.find((n) => n.movieId === cycle.winnerMovieId)?.by ?? null,
    mine: mineRow
      ? {
          id: mineRow.id,
          cycleId: mineRow.cycleId,
          movieId: mineRow.movieId,
          userId: mineRow.userId,
          rating: mineRow.rating,
          notes: mineRow.notes,
          favPersonId: mineRow.favPersonId,
          favQuote: mineRow.favQuote,
          createdAt: mineRow.createdAt,
          updatedAt: mineRow.updatedAt,
        }
      : null,
    myAttendance: myAtt ? myAtt.present : null,
    others: unlocked
      ? othersAll.map((r) => ({
          userId: r.userId,
          name: r.name,
          avatarUrl: r.avatarUrl,
          rating: r.rating,
          notes: r.notes,
          favPerson: r.favPerson,
          favQuote: r.favQuote,
          updatedAt: r.updatedAt,
        }))
      : [],
    othersHidden: !unlocked,
    othersCount: othersAll.length,
    // The group average would give the game away too.
    avgRating: unlocked && rated.length ? rated.reduce((a, b) => a + b, 0) / rated.length : null,
    attendees: att.map((a) => ({ userId: a.userId, name: a.name, present: a.present })),
    members,
    spins: spinRows,
    nominees: nomRows.map((n) => ({
      title: n.title,
      by: n.by,
      eliminatedRound: n.eliminatedRound,
    })),
  };
}

/** Movie nights where we watched this movie (for the movie page). */
export async function nightsForMovie(groupId: number, movieId: number) {
  return db
    .select({ cycleId: cycles.id, watchDate: cycles.watchDate, status: cycles.status })
    .from(cycles)
    .where(and(eq(cycles.groupId, groupId), eq(cycles.winnerMovieId, movieId), HAS_NIGHT))
    .orderBy(...newestNightFirst);
}
