import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Membership } from "./group";
import { posterUrl, profileUrl } from "./tmdb-images";
import {
  BALLOT_SIZE,
  finaleStep,
  instantRunoff,
  type CountRound,
  type NomineeKind,
  type PeriodData,
  type PoolId,
} from "./awards-shared";

const { awardEvents, awardCategories, awardNominees, awardNominations, ballots } = schema;

export type AwardEvent = typeof awardEvents.$inferSelect;
export type AwardCategory = typeof awardCategories.$inferSelect & { pool: PoolId };

/** Movie nights (and their credits) for nominee pools; every watched night when no range. */
export async function loadPeriodData(groupId: number, range?: { start: string; end: string }): Promise<PeriodData> {
  const inRange = range
    ? sql`and c.watch_date between ${range.start} and ${range.end}`
    : sql``;
  const nights = await db.all<{
    cycle_id: number;
    date: string;
    movie_id: number;
    title: string;
    year: number | null;
    poster_path: string | null;
    picker_id: number | null;
  }>(sql`
    select c.id as cycle_id, c.watch_date as date, m.id as movie_id, m.title, m.year,
      m.poster_path,
      (select n.user_id from nominations n where n.cycle_id = c.id and n.movie_id = c.winner_movie_id) as picker_id
    from cycles c join movies m on m.id = c.winner_movie_id
    where c.group_id = ${groupId} and c.status = 'watched' and c.watch_date is not null ${inRange}
    order by c.watch_date, c.id`);

  const movieIds = [...new Set(nights.map((n) => n.movie_id))];
  const credits = movieIds.length
    ? await db
        .select({
          movieId: schema.movieCredits.movieId,
          personId: schema.people.id,
          name: schema.people.name,
          gender: schema.people.gender,
          profilePath: schema.people.profilePath,
          role: schema.movieCredits.role,
          character: schema.movieCredits.character,
          order: schema.movieCredits.order,
        })
        .from(schema.movieCredits)
        .innerJoin(schema.people, eq(schema.people.id, schema.movieCredits.personId))
        .where(inArray(schema.movieCredits.movieId, movieIds))
    : [];

  const members = await db
    .select({ id: schema.users.id, name: schema.users.name, avatarUrl: schema.users.avatarUrl })
    .from(schema.groupMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
    .where(eq(schema.groupMembers.groupId, groupId))
    .orderBy(asc(schema.users.name));

  return {
    nights: nights.map((n) => ({
      cycleId: n.cycle_id,
      date: n.date,
      movieId: n.movie_id,
      title: n.title,
      year: n.year,
      poster: posterUrl(n.poster_path, "w185"),
      pickerId: n.picker_id,
    })),
    credits: credits.map(({ profilePath, ...c }) => ({ ...c, photo: profileUrl(profilePath, "w185") })),
    members,
  };
}

export async function getEvent(groupId: number, eventId: number) {
  const event = await db.query.awardEvents.findFirst({
    where: and(eq(awardEvents.id, eventId), eq(awardEvents.groupId, groupId)),
  });
  if (!event) return null;
  const categories = (await db
    .select()
    .from(awardCategories)
    .where(eq(awardCategories.eventId, event.id))
    .orderBy(asc(awardCategories.sortOrder), asc(awardCategories.id))) as AwardCategory[];
  return { event, categories };
}

export async function listEvents(groupId: number) {
  return db.select().from(awardEvents).where(eq(awardEvents.groupId, groupId)).orderBy(desc(awardEvents.number));
}

/** The event still taking nominations or votes, if any. */
export async function getOpenEvent(groupId: number) {
  return (
    (await db.query.awardEvents.findFirst({
      where: and(eq(awardEvents.groupId, groupId), ne(awardEvents.status, "revealed")),
    })) ?? null
  );
}

/** A stored nominee, ready to show. */
export type NomineeView = {
  id: number;
  categoryId: number;
  key: string;
  label: string;
  sub: string;
  img: string | null;
  kind: NomineeKind;
  userId: number | null;
  onBallot: boolean;
  /** How many members nominated it (only ever sent once nominations have closed) */
  count: number;
};

export async function getNominees(categoryIds: number[], onlyBallot = false): Promise<NomineeView[]> {
  if (!categoryIds.length) return [];
  // A performance's character and role come from its credit, preferring the cast one.
  const credit = (column: "character" | "role") => sql.raw(`(
        select mc.${column} from movie_credits mc
        where mc.movie_id = n.movie_id and mc.person_id = n.person_id
        order by (mc.role = 'cast') desc limit 1)`);
  const rows = await db.all<{
    id: number;
    category_id: number;
    key: string;
    write_in: string | null;
    on_ballot: number;
    user_id: number | null;
    movie_title: string | null;
    movie_year: number | null;
    poster_path: string | null;
    person_name: string | null;
    profile_path: string | null;
    character: string | null;
    role: string | null;
    user_name: string | null;
    avatar_url: string | null;
    count: number;
  }>(sql`
    select n.id, n.category_id, n.key, n.write_in, n.on_ballot, n.user_id,
      m.title as movie_title, m.year as movie_year, m.poster_path,
      p.name as person_name, p.profile_path,
      case when n.person_id is not null then ${credit("character")} end as character,
      case when n.person_id is not null then ${credit("role")} end as role,
      u.name as user_name, u.avatar_url,
      (select count(*) from award_nominations an where an.nominee_id = n.id) as count
    from award_nominees n
    left join movies m on m.id = n.movie_id
    left join people p on p.id = n.person_id
    left join users u on u.id = n.user_id
    where n.category_id in ${sql.raw(`(${categoryIds.map(Number).join(",")})`)}
      ${onlyBallot ? sql`and n.on_ballot` : sql``}
    order by n.id`);

  return rows.map((r) => {
    const base = { id: r.id, categoryId: r.category_id, key: r.key, onBallot: Boolean(r.on_ballot), count: r.count };
    if (r.write_in) {
      return { ...base, label: r.write_in, sub: "Write-in", img: null, kind: "writein", userId: null };
    }
    if (r.key.startsWith("u")) {
      return { ...base, label: r.user_name ?? "A former member", sub: "Member", img: r.avatar_url, kind: "member", userId: r.user_id };
    }
    if (r.person_name) {
      const sub = r.role === "director" ? r.movie_title ?? "" : `${r.character || "—"} · ${r.movie_title ?? ""}`;
      return { ...base, label: r.person_name, sub, img: profileUrl(r.profile_path, "w185"), kind: "person", userId: null };
    }
    return {
      ...base,
      label: r.movie_title ?? "Unknown movie",
      sub: r.movie_year ? String(r.movie_year) : "",
      img: posterUrl(r.poster_path, "w185"),
      kind: "movie",
      userId: null,
    };
  });
}

/** This member's nominations in an event: nominee keys by category. */
export async function myNominations(eventId: number, userId: number) {
  const rows = await db
    .select({ categoryId: awardNominees.categoryId, key: awardNominees.key })
    .from(awardNominations)
    .innerJoin(awardNominees, eq(awardNominees.id, awardNominations.nomineeId))
    .innerJoin(awardCategories, eq(awardCategories.id, awardNominees.categoryId))
    .where(and(eq(awardCategories.eventId, eventId), eq(awardNominations.userId, userId)))
    .orderBy(asc(awardNominations.createdAt));
  const out: Record<number, string[]> = {};
  for (const r of rows) (out[r.categoryId] ??= []).push(r.key);
  return out;
}

export async function myBallots(eventId: number, userId: number) {
  const rows = await db
    .select({ categoryId: ballots.categoryId, ranked: ballots.rankedNomineeIds })
    .from(ballots)
    .innerJoin(awardCategories, eq(awardCategories.id, ballots.categoryId))
    .where(and(eq(awardCategories.eventId, eventId), eq(ballots.userId, userId)));
  return Object.fromEntries(rows.map((r) => [r.categoryId, r.ranked])) as Record<number, number[]>;
}

/** Who has nominated (anything) and who has voted (in every category with a ballot). */
export async function turnout(eventId: number, groupId: number) {
  const [members, nominated, voted, ballotCats] = await Promise.all([
    db
      .select({ id: schema.users.id, name: schema.users.name, avatarUrl: schema.users.avatarUrl })
      .from(schema.groupMembers)
      .innerJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
      .where(eq(schema.groupMembers.groupId, groupId))
      .orderBy(asc(schema.users.name)),
    db
      .selectDistinct({ userId: awardNominations.userId })
      .from(awardNominations)
      .innerJoin(awardNominees, eq(awardNominees.id, awardNominations.nomineeId))
      .innerJoin(awardCategories, eq(awardCategories.id, awardNominees.categoryId))
      .where(eq(awardCategories.eventId, eventId)),
    db
      .select({ userId: ballots.userId, n: sql<number>`count(*)` })
      .from(ballots)
      .innerJoin(awardCategories, eq(awardCategories.id, ballots.categoryId))
      .where(eq(awardCategories.eventId, eventId))
      .groupBy(ballots.userId),
    db
      .selectDistinct({ id: awardNominees.categoryId })
      .from(awardNominees)
      .innerJoin(awardCategories, eq(awardCategories.id, awardNominees.categoryId))
      .where(and(eq(awardCategories.eventId, eventId), eq(awardNominees.onBallot, true))),
  ]);
  const nominatedIds = new Set(nominated.map((r) => r.userId));
  const votedIds = new Set(voted.filter((r) => r.n >= ballotCats.length && ballotCats.length > 0).map((r) => r.userId));
  return {
    members,
    nominated: members.filter((m) => nominatedIds.has(m.id)).map((m) => m.id),
    voted: members.filter((m) => votedIds.has(m.id)).map((m) => m.id),
  };
}

export type AwardResult = {
  category: AwardCategory;
  nominees: NomineeView[];
  rounds: CountRound[];
  winner: NomineeView | null;
  ballotCount: number;
};

/**
 * The count for every category that had a ballot, in show order. Only call once voting has
 * closed: ballots are frozen from then on, so the results never change.
 */
export async function getResults(categories: AwardCategory[]): Promise<AwardResult[]> {
  const nominees = await getNominees(
    categories.map((c) => c.id),
    true,
  );
  const allBallots = categories.length
    ? await db
        .select({ categoryId: ballots.categoryId, ranked: ballots.rankedNomineeIds })
        .from(ballots)
        .where(inArray(ballots.categoryId, categories.map((c) => c.id)))
    : [];
  return categories
    .map((category) => {
      const own = nominees.filter((n) => n.categoryId === category.id);
      const cast = allBallots.filter((b) => b.categoryId === category.id).map((b) => b.ranked);
      const { rounds, winner } = instantRunoff(
        cast,
        own.map((n) => n.id),
      );
      return {
        category,
        nominees: own,
        rounds,
        winner: own.find((n) => n.id === winner) ?? null,
        ballotCount: cast.filter((b) => b.some((id) => own.some((n) => n.id === id))).length,
      };
    })
    .filter((r) => r.nominees.length > 0);
}

/** Pick the ballot: the BALLOT_SIZE most-nominated in each category (ties: nominated first). */
export async function fillBallots(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], eventId: number) {
  const cats = await tx.select({ id: awardCategories.id }).from(awardCategories).where(eq(awardCategories.eventId, eventId));
  const ids = cats.map((c) => c.id);
  if (!ids.length) return;
  await tx.update(awardNominees).set({ onBallot: false }).where(inArray(awardNominees.categoryId, ids));
  await tx.run(sql`
    update award_nominees set on_ballot = true where id in (
      select id from (
        select n.id, row_number() over (
          partition by n.category_id
          order by (select count(*) from award_nominations an where an.nominee_id = n.id) desc, n.id
        ) as r,
        (select count(*) from award_nominations an where an.nominee_id = n.id) as c
        from award_nominees n
        where n.category_id in ${sql.raw(`(${ids.join(",")})`)}
      ) ranked where r <= ${BALLOT_SIZE} and c > 0
    )`);
}

// ── The banner ─────────────────────────────────────────────────────────────

export type AwardsBannerInfo = {
  eventId: number;
  name: string;
  /** What to say: nominate, vote, or watch the show */
  ask: "nominate" | "vote" | "show" | null;
};

/** Nudge members while an event needs them, and everyone while the live reveal is on. */
export async function getAwardsBanner({ user, group }: Membership): Promise<AwardsBannerInfo | null> {
  const event = await db.query.awardEvents.findFirst({
    where: eq(awardEvents.groupId, group.id),
    orderBy: desc(awardEvents.number),
  });
  if (!event) return null;
  const base = { eventId: event.id, name: event.name };

  if (event.status === "revealed") {
    const [{ n }] = await db
      .select({ n: sql<number>`count(distinct ${awardNominees.categoryId})` })
      .from(awardNominees)
      .innerJoin(awardCategories, eq(awardCategories.id, awardNominees.categoryId))
      .where(and(eq(awardCategories.eventId, event.id), eq(awardNominees.onBallot, true)));
    return event.revealStep > 0 && event.revealStep < finaleStep(n) ? { ...base, ask: "show" } : null;
  }
  if (event.status === "nominating") {
    const mine = await myNominations(event.id, user.id);
    return { ...base, ask: Object.keys(mine).length ? null : "nominate" };
  }
  const t = await turnout(event.id, group.id);
  return { ...base, ask: t.voted.includes(user.id) ? null : "vote" };
}
