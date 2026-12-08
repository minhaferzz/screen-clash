import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";

export type Cycle = typeof schema.cycles.$inferSelect;

export const NOMINATION_CAP_MIN = 1;
export const NOMINATION_CAP_MAX = 10;

function firstOfMonth(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function addMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return firstOfMonth(new Date(y, m, 1));
}

/**
 * The round we're currently working on: the latest cycle that hasn't been watched.
 * If every cycle has been watched (or none exist), a new one is opened — for this
 * calendar month if it's free, otherwise the month after the last one.
 */
export async function getActiveCycle(groupId: number): Promise<Cycle> {
  const open = await db.query.cycles.findFirst({
    where: and(eq(schema.cycles.groupId, groupId), ne(schema.cycles.status, "watched")),
    orderBy: desc(schema.cycles.month),
  });
  if (open) return open;

  const last = await db.query.cycles.findFirst({
    where: eq(schema.cycles.groupId, groupId),
    orderBy: desc(schema.cycles.month),
  });
  const thisMonth = firstOfMonth(new Date());
  const month = last && last.month >= thisMonth ? addMonth(last.month) : thisMonth;

  const [created] = await db
    .insert(schema.cycles)
    .values({ groupId, month })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  // Lost a race with another request creating the same month.
  return (await db.query.cycles.findFirst({
    where: and(eq(schema.cycles.groupId, groupId), eq(schema.cycles.month, month)),
  }))!;
}

export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
}

export type Nominee = {
  nominationId: number;
  movieId: number;
  tmdbId: number;
  title: string;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  runtime: number | null;
  nominatedBy: string;
  nominatedById: number;
  eliminatedRound: number | null;
  /** Added in the last few seconds (for a highlight) */
  justAdded: boolean;
  /** Month label of a previous round where we watched it, if any */
  watchedIn: string | null;
};

/** Nominees in stable wheel order (oldest nomination first). */
export async function getNominees(cycleId: number, groupId: number): Promise<Nominee[]> {
  const rows = await db
    .select({
      nominationId: schema.nominations.id,
      movieId: schema.movies.id,
      tmdbId: schema.movies.tmdbId,
      title: schema.movies.title,
      year: schema.movies.year,
      posterPath: schema.movies.posterPath,
      backdropPath: schema.movies.backdropPath,
      runtime: schema.movies.runtime,
      nominatedBy: schema.users.name,
      nominatedById: schema.users.id,
      eliminatedRound: schema.nominations.eliminatedRound,
      justAdded: sql<boolean>`${schema.nominations.createdAt} > now() - interval '10 seconds'`,
    })
    .from(schema.nominations)
    .innerJoin(schema.movies, eq(schema.movies.id, schema.nominations.movieId))
    .innerJoin(schema.users, eq(schema.users.id, schema.nominations.userId))
    .where(eq(schema.nominations.cycleId, cycleId))
    .orderBy(asc(schema.nominations.id));

  const watched = await watchedMonths(
    groupId,
    rows.map((r) => r.movieId),
  );
  return rows.map((r) => ({ ...r, watchedIn: watched.get(r.movieId) ?? null }));
}

/** movieId → month label for movies this group has already watched. */
export async function watchedMonths(groupId: number, movieIds: number[]) {
  const out = new Map<number, string>();
  if (!movieIds.length) return out;
  const rows = await db
    .select({ movieId: schema.cycles.winnerMovieId, month: schema.cycles.month })
    .from(schema.cycles)
    .where(
      and(
        eq(schema.cycles.groupId, groupId),
        eq(schema.cycles.status, "watched"),
        inArray(schema.cycles.winnerMovieId, movieIds),
      ),
    );
  for (const r of rows) if (r.movieId) out.set(r.movieId, monthLabel(r.month));
  return out;
}

export type SpinLogEntry = {
  id: number;
  round: number;
  title: string;
  variant: string | null;
  createdAt: Date;
};

export async function getSpinLog(cycleId: number): Promise<SpinLogEntry[]> {
  return db
    .select({
      id: schema.spins.id,
      round: schema.spins.round,
      title: schema.movies.title,
      variant: schema.spins.animationVariant,
      createdAt: schema.spins.createdAt,
    })
    .from(schema.spins)
    .innerJoin(schema.movies, eq(schema.movies.id, schema.spins.eliminatedMovieId))
    .where(and(eq(schema.spins.cycleId, cycleId), eq(schema.spins.undone, false)))
    .orderBy(asc(schema.spins.round));
}

export const remaining = (nominees: Nominee[]) =>
  nominees.filter((n) => n.eliminatedRound === null);
