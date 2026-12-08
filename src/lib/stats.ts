import "server-only";
import { and, eq, inArray, lt } from "drizzle-orm";
import { db, schema } from "@/db";
import { SELECTORS, isSelectorId, type Family, type SelectorId } from "./selectors";

const { cycles, movies, nominations, reviews, attendance, users, groupMembers, spins } = schema;

/** A knockout's animation, for the stats: the wheel's exits by name, other games by game. */
function variantLabel(variant: string | null) {
  if (!variant) return "classic";
  if (variant.startsWith("hops:")) return "hot potato";
  if (variant === "drop") return "prize drop";
  if (variant.startsWith("race:")) return "the race";
  return variant;
}

export type Night = {
  cycleId: number;
  date: string;
  movie: {
    id: number;
    title: string;
    year: number | null;
    posterPath: string | null;
    runtime: number | null;
    genres: string[];
  };
  ratings: { userId: number; rating: number }[];
  avg: number | null;
  spread: number | null;
};

export type MemberStat = {
  id: number;
  name: string;
  nominations: number;
  wins: number;
  /** Average group score of the movies they nominated that won */
  pickAvg: number | null;
  rated: number;
  avgGiven: number | null;
  /** Mean distance from everyone else's average on the same night */
  hotTake: number | null;
  attended: number;
  /** Nights we know about either way (checked in, missed, or reviewed) */
  attendanceKnown: number;
  /** Times their nomination made it to the final two and lost */
  bridesmaid: number;
};

export type Pair = { a: number; b: number; diff: number; n: number };

/** The average group score of some nights, and how many nights that is. */
export type ScoreGroup = { avg: number | null; nights: number };

/** How a night's movie was chosen, for luck vs. choice. */
export type PickedHow = Family | "overruled" | "justPicked";

export type Stats = {
  years: string[];
  nights: Night[];
  /** Watched nights the viewer hasn't rated yet, kept out of every number below */
  lockedCount: number;
  hours: number;
  avgRating: number | null;
  genres: { label: string; value: number }[];
  decades: { label: string; value: number }[];
  actors: { id: number; name: string; value: number }[];
  directors: { id: number; name: string; value: number }[];
  members: MemberStat[];
  pairs: Pair[];
  /** Luck vs. choice: how well-liked the movies are, by how they were chosen */
  luck: {
    how: Record<PickedHow, ScoreGroup>;
    games: { id: SelectorId; name: string; avg: number; nights: number }[];
  };
  spinner: {
    spins: number;
    undone: number;
    overrides: number;
    variants: { label: string; value: number }[];
    neverPicked: { id: number; title: string; value: number }[];
  };
};

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const sd = (xs: number[]) => {
  const m = mean(xs);
  if (m === null || xs.length < 2) return null;
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length);
};

function tally<K>(items: K[]) {
  const m = new Map<K, number>();
  for (const k of items) m.set(k, (m.get(k) ?? 0) + 1);
  return m;
}

/**
 * Everything the stats page shows, for one year or all time. Ratings for a night
 * only count once the viewer has rated it or said they missed it, so stats never
 * spoil the hide-until-you-rate rule.
 */
export async function getStats(groupId: number, viewerId: number, year?: string): Promise<Stats> {
  const allCycles = await db
    .select({
      id: cycles.id,
      watchDate: cycles.watchDate,
      createdAt: cycles.createdAt,
      status: cycles.status,
      suggested: cycles.suggestedMovieId,
      winner: cycles.winnerMovieId,
      selector: cycles.selector,
    })
    .from(cycles)
    .where(eq(cycles.groupId, groupId));

  // A night counts in the year of its date; a round with no date yet, the year it opened.
  const dateOf = (c: (typeof allCycles)[number]) =>
    c.watchDate ?? c.createdAt.toISOString().slice(0, 10);
  const years = [
    ...new Set(allCycles.filter((c) => c.status === "watched").map((c) => dateOf(c).slice(0, 4))),
  ].sort((a, b) => b.localeCompare(a));
  const inYear = allCycles.filter((c) => !year || dateOf(c).startsWith(year));
  const cycleIds = inYear.map((c) => c.id);
  const watched = inYear.filter((c) => c.status === "watched" && c.winner !== null);
  const watchedIds = watched.map((c) => c.id);
  const none = [-1];

  const [members, movieRows, reviewRows, attendanceRows, nominationRows, spinRows] =
    await Promise.all([
      db
        .select({ id: users.id, name: users.name })
        .from(groupMembers)
        .innerJoin(users, eq(users.id, groupMembers.userId))
        .where(eq(groupMembers.groupId, groupId))
        .orderBy(users.name),
      db
        .select({
          id: movies.id,
          title: movies.title,
          year: movies.year,
          posterPath: movies.posterPath,
          runtime: movies.runtime,
          genres: movies.genres,
        })
        .from(movies)
        .where(inArray(movies.id, watched.length ? watched.map((c) => c.winner!) : none)),
      db
        .select({ cycleId: reviews.cycleId, userId: reviews.userId, rating: reviews.rating })
        .from(reviews)
        .where(inArray(reviews.cycleId, watchedIds.length ? watchedIds : none)),
      db
        .select()
        .from(attendance)
        .where(inArray(attendance.cycleId, watchedIds.length ? watchedIds : none)),
      db
        .select({
          cycleId: nominations.cycleId,
          movieId: nominations.movieId,
          userId: nominations.userId,
          eliminatedRound: nominations.eliminatedRound,
          title: movies.title,
        })
        .from(nominations)
        .innerJoin(movies, eq(movies.id, nominations.movieId))
        .where(inArray(nominations.cycleId, cycleIds.length ? cycleIds : none)),
      db
        .select({ cycleId: spins.cycleId, variant: spins.animationVariant, undone: spins.undone })
        .from(spins)
        .where(inArray(spins.cycleId, cycleIds.length ? cycleIds : none)),
    ]);

  // ── Which nights the viewer may see numbers for ──
  const unlocked = new Set<number>();
  for (const r of reviewRows)
    if (r.userId === viewerId && r.rating !== null) unlocked.add(r.cycleId);
  for (const a of attendanceRows) if (a.userId === viewerId && !a.present) unlocked.add(a.cycleId);
  const lockedCount = watched.filter(
    (c) => !unlocked.has(c.id) && reviewRows.some((r) => r.cycleId === c.id && r.rating !== null),
  ).length;

  const movieById = new Map(movieRows.map((m) => [m.id, m]));
  const nights: Night[] = watched
    .sort((a, b) => dateOf(a).localeCompare(dateOf(b)) || a.id - b.id)
    .map((c) => {
      const ratings = unlocked.has(c.id)
        ? reviewRows
            .filter((r) => r.cycleId === c.id && r.rating !== null)
            .map((r) => ({ userId: r.userId, rating: r.rating! }))
        : [];
      const rs = ratings.map((r) => r.rating);
      return {
        cycleId: c.id,
        date: dateOf(c),
        movie: movieById.get(c.winner!)!,
        ratings,
        avg: mean(rs),
        spread: sd(rs),
      };
    });

  // ── Group ──
  const hours = nights.reduce((a, n) => a + (n.movie.runtime ?? 0), 0) / 60;
  const avgRating = mean(nights.filter((n) => n.avg !== null).map((n) => n.avg!));
  const top = <K>(m: Map<K, number>, n: number) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n);
  const genres = top(tally(nights.flatMap((n) => n.movie.genres)), 8).map(([label, value]) => ({
    label,
    value,
  }));
  const decades = [
    ...tally(
      nights.filter((n) => n.movie.year).map((n) => `${Math.floor(n.movie.year! / 10) * 10}s`),
    ),
  ]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, value]) => ({ label, value }));

  const credits = nights.length
    ? await db
        .select({
          movieId: schema.movieCredits.movieId,
          personId: schema.people.id,
          name: schema.people.name,
          role: schema.movieCredits.role,
        })
        .from(schema.movieCredits)
        .innerJoin(schema.people, eq(schema.people.id, schema.movieCredits.personId))
        .where(
          and(
            inArray(
              schema.movieCredits.movieId,
              nights.map((n) => n.movie.id),
            ),
            // Billed cast only; nobody counts the fourth henchman.
            lt(schema.movieCredits.order, 10),
          ),
        )
    : [];
  const people = (role: "cast" | "director") => {
    const names = new Map<number, string>();
    const ids: number[] = [];
    for (const c of credits.filter((c) => c.role === role)) {
      names.set(c.personId, c.name);
      ids.push(c.personId);
    }
    return top(tally(ids), 8)
      .filter(([, v]) => v > 1)
      .map(([id, value]) => ({ id, name: names.get(id)!, value }));
  };

  // ── Members ──
  const finalRound = new Map<number, number>();
  for (const n of nominationRows) {
    if (n.eliminatedRound !== null) {
      finalRound.set(n.cycleId, Math.max(finalRound.get(n.cycleId) ?? 0, n.eliminatedRound));
    }
  }
  const winnerOf = new Map(inYear.map((c) => [c.id, c.winner]));
  const nightAvg = new Map(nights.map((n) => [n.cycleId, n.avg]));

  const memberStats: MemberStat[] = members.map((m) => {
    const noms = nominationRows.filter((n) => n.userId === m.id);
    const wins = noms.filter((n) => winnerOf.get(n.cycleId) === n.movieId);
    const mine = nights.flatMap((n) =>
      n.ratings.filter((r) => r.userId === m.id).map((r) => ({ night: n, rating: r.rating })),
    );
    const hot = mine
      .map(({ night, rating }) => {
        const others = night.ratings.filter((r) => r.userId !== m.id).map((r) => r.rating);
        return others.length ? Math.abs(rating - mean(others)!) : null;
      })
      .filter((x): x is number => x !== null);
    const present = new Set<number>();
    const known = new Set<number>();
    for (const a of attendanceRows.filter((a) => a.userId === m.id)) {
      known.add(a.cycleId);
      if (a.present) present.add(a.cycleId);
    }
    for (const r of reviewRows.filter((r) => r.userId === m.id)) {
      known.add(r.cycleId);
      present.add(r.cycleId);
    }
    return {
      id: m.id,
      name: m.name,
      nominations: noms.length,
      wins: wins.length,
      pickAvg: mean(wins.map((w) => nightAvg.get(w.cycleId)).filter((x): x is number => x != null)),
      rated: mine.length,
      avgGiven: mean(mine.map((x) => x.rating)),
      hotTake: mean(hot),
      attended: present.size,
      attendanceKnown: known.size,
      bridesmaid: noms.filter(
        (n) =>
          n.eliminatedRound !== null &&
          n.eliminatedRound === finalRound.get(n.cycleId) &&
          winnerOf.get(n.cycleId) !== n.movieId,
      ).length,
    };
  });

  // ── Taste compatibility: average gap between two people's scores on shared nights ──
  const pairs: Pair[] = [];
  for (let i = 0; i < members.length; i++) {
    for (let j = i + 1; j < members.length; j++) {
      const gaps: number[] = [];
      for (const n of nights) {
        const a = n.ratings.find((r) => r.userId === members[i].id);
        const b = n.ratings.find((r) => r.userId === members[j].id);
        if (a && b) gaps.push(Math.abs(a.rating - b.rating));
      }
      if (gaps.length) {
        pairs.push({ a: members[i].id, b: members[j].id, diff: mean(gaps)!, n: gaps.length });
      }
    }
  }

  // ── Luck vs. choice ──
  const nominatedIn = (c: (typeof inYear)[number]) =>
    nominationRows.some((n) => n.cycleId === c.id && n.movieId === c.winner);
  const overruled = (c: (typeof inYear)[number]) =>
    c.winner !== null && ((c.suggested !== null && c.suggested !== c.winner) || !nominatedIn(c));
  const cycleById = new Map(inYear.map((c) => [c.id, c]));
  const scored = nights.filter((n) => n.avg !== null);
  const howOf = (n: Night): PickedHow => {
    const c = cycleById.get(n.cycleId)!;
    if (!isSelectorId(c.selector)) return "justPicked";
    if (overruled(c)) return "overruled";
    return SELECTORS[c.selector].family;
  };
  const group = (list: Night[]): ScoreGroup => ({
    avg: mean(list.map((n) => n.avg!)),
    nights: list.length,
  });
  const how = Object.fromEntries(
    (["chance", "together", "overruled", "justPicked"] as PickedHow[]).map((h) => [
      h,
      group(scored.filter((n) => howOf(n) === h)),
    ]),
  ) as Record<PickedHow, ScoreGroup>;
  const games = Object.values(SELECTORS)
    .map((g) => {
      const list = scored.filter(
        (n) => howOf(n) !== "overruled" && cycleById.get(n.cycleId)!.selector === g.id,
      );
      return { id: g.id, name: g.name, ...group(list) };
    })
    .filter((g): g is typeof g & { avg: number } => g.avg !== null)
    .sort((a, b) => b.avg - a.avg);

  // ── Spinner ──
  const real = spinRows.filter((s) => !s.undone);
  const overrides = inYear.filter(overruled).length;
  const everWon = new Set(allCycles.map((c) => c.winner));
  const titles = new Map(nominationRows.map((n) => [n.movieId, n.title]));
  const neverPicked = top(
    tally(nominationRows.filter((n) => !everWon.has(n.movieId)).map((n) => n.movieId)),
    5,
  )
    .filter(([, v]) => v > 1)
    .map(([id, value]) => ({ id, title: titles.get(id)!, value }));

  return {
    years,
    nights,
    lockedCount,
    hours,
    avgRating,
    genres,
    decades,
    actors: people("cast"),
    directors: people("director"),
    members: memberStats,
    pairs,
    luck: { how, games },
    spinner: {
      spins: real.length,
      undone: spinRows.length - real.length,
      overrides,
      variants: top(tally(real.map((s) => variantLabel(s.variant))), 8).map(([label, value]) => ({
        label,
        value,
      })),
      neverPicked,
    },
  };
}
