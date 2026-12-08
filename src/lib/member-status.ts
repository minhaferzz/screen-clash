import "server-only";
import { and, count, eq, isNotNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { newestNightFirst } from "./cycles";

const { cycles, nominations, reviews, attendance, movies } = schema;

/**
 * Who the group is waiting on: each member's nominations while the round is open, and
 * whether they've rated the last night we watched (never what they gave it).
 */
export type MemberStatus = {
  /** While nominations are open; null otherwise */
  nominating: { cycleId: number; cap: number; counts: Record<number, number> } | null;
  /** The latest night we watched, until everyone has rated it or said they missed it */
  lastNight: {
    cycleId: number;
    title: string;
    rated: number[];
    missed: number[];
    /** Members marked for that night, or in the group by then (anyone newer isn't asked to rate it) */
    asked: number[];
  } | null;
};

export async function getMemberStatus(
  groupId: number,
  nominationCap: number,
  members: { id: number; joinedAt: Date }[],
): Promise<MemberStatus> {
  const [open, [last]] = await Promise.all([
    db.query.cycles.findFirst({
      where: and(eq(cycles.groupId, groupId), eq(cycles.status, "nominating")),
      columns: { id: true },
    }),
    db
      .select({ id: cycles.id, title: movies.title, watchDate: cycles.watchDate })
      .from(cycles)
      .innerJoin(movies, eq(movies.id, cycles.winnerMovieId))
      .where(and(eq(cycles.groupId, groupId), eq(cycles.status, "watched")))
      .orderBy(...newestNightFirst)
      .limit(1),
  ]);

  const [noms, rated, seen] = await Promise.all([
    open
      ? db
          .select({ userId: nominations.userId, n: count() })
          .from(nominations)
          .where(eq(nominations.cycleId, open.id))
          .groupBy(nominations.userId)
      : Promise.resolve([]),
    last
      ? db
          .select({ userId: reviews.userId })
          .from(reviews)
          .where(and(eq(reviews.cycleId, last.id), isNotNull(reviews.rating)))
      : Promise.resolve([]),
    last
      ? db
          .select({ userId: attendance.userId, present: attendance.present })
          .from(attendance)
          .where(eq(attendance.cycleId, last.id))
      : Promise.resolve([]),
  ]);

  const missed = seen.filter((r) => !r.present).map((r) => r.userId);
  const marked = new Set(seen.map((r) => r.userId));
  const done = new Set([...rated.map((r) => r.userId), ...missed]);
  // Ask whoever was marked there or not, plus anyone in the group by the end of that day (undated
  // nights ask everyone). Someone who joined later isn't asked about a night before them.
  const nightEnd = last?.watchDate ? new Date(`${last.watchDate}T23:59:59`) : null;
  const asked = members
    .filter((m) => marked.has(m.id) || !nightEnd || m.joinedAt <= nightEnd)
    .map((m) => m.id);
  const everyoneDone = asked.every((id) => done.has(id));

  return {
    nominating: open
      ? {
          cycleId: open.id,
          cap: nominationCap,
          counts: Object.fromEntries(noms.map((r) => [r.userId, r.n])),
        }
      : null,
    lastNight:
      last && !everyoneDone
        ? {
            cycleId: last.id,
            title: last.title,
            rated: rated.map((r) => r.userId),
            missed,
            asked,
          }
        : null,
  };
}
