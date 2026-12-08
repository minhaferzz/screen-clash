"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, inArray, max, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAdmin, requireMember } from "@/lib/group";
import { broadcastAwards } from "@/lib/realtime";
import { fillBallots, loadPeriodData } from "@/lib/awards";
import {
  NOMINATIONS_PER_MEMBER,
  POOLS,
  buildPool,
  finaleStep,
  isIsoDate,
  isPoolId,
  writeInKey,
} from "@/lib/awards-shared";

export type ActionResult = { error?: string };

const { awardEvents, awardCategories, awardNominees, awardNominations, ballots } = schema;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const MAX_CATEGORIES = 20;
const MAX_NAME = 80;
const MAX_WRITE_IN = 80;

function refresh(eventId: number) {
  revalidatePath("/", "layout"); // the awards banner sits in the nav on every page
  broadcastAwards({ eventId, type: "changed" });
}

async function lockEvent(tx: Tx, eventId: number, groupId: number) {
  const [event] = await tx
    .select()
    .from(awardEvents)
    .where(and(eq(awardEvents.id, eventId), eq(awardEvents.groupId, groupId)))
    .for("update");
  return event;
}

/** A category of this group's event, with the event locked for the rest of the transaction. */
async function lockCategory(tx: Tx, categoryId: number, groupId: number) {
  const [cat] = await tx.select().from(awardCategories).where(eq(awardCategories.id, categoryId));
  if (!cat) return null;
  const event = await lockEvent(tx, cat.eventId, groupId);
  return event ? { cat, event } : null;
}

// ── Setup ──────────────────────────────────────────────────────────────────

export async function createEvent(input: {
  name: string;
  start: string;
  end: string;
  categories: { pool: string; name: string }[];
}): Promise<ActionResult & { href?: string }> {
  const { group } = await requireAdmin();
  const name = input.name.trim().slice(0, MAX_NAME);
  if (!name) return { error: "Give it a name" };
  if (!isIsoDate(input.start) || !isIsoDate(input.end) || input.start > input.end) {
    return { error: "Pick a start date on or before the end date" };
  }
  const cats = input.categories
    .map((c) => ({ pool: c.pool, name: c.name.trim().slice(0, MAX_NAME) }))
    .filter((c) => c.name && isPoolId(c.pool));
  if (!cats.length) return { error: "Add at least one category" };
  if (cats.length > MAX_CATEGORIES) return { error: `At most ${MAX_CATEGORIES} categories` };

  const data = await loadPeriodData(group.id, { start: input.start, end: input.end });
  if (!data.nights.length) return { error: "There are no movie nights in those dates" };

  const result = await db.transaction(async (tx) => {
    // One at a time: lock the group's events while checking.
    await tx.execute(sql`select 1 from groups where id = ${group.id} for update`);
    const [open] = await tx
      .select({ n: count() })
      .from(awardEvents)
      .where(and(eq(awardEvents.groupId, group.id), sql`${awardEvents.status} <> 'revealed'`));
    if (open.n > 0) return { error: "Finish the awards already under way first" };
    const [{ last }] = await tx.select({ last: max(awardEvents.number) }).from(awardEvents).where(eq(awardEvents.groupId, group.id));
    const [event] = await tx
      .insert(awardEvents)
      .values({ groupId: group.id, number: (last ?? 0) + 1, name, periodStart: input.start, periodEnd: input.end })
      .returning();
    await tx.insert(awardCategories).values(
      cats.map((c, i) => ({
        eventId: event.id,
        name: c.name,
        pool: c.pool,
        type: POOLS[c.pool as keyof typeof POOLS].type,
        sortOrder: i,
      })),
    );
    return { eventId: event.id };
  });
  if ("error" in result) return result;
  refresh(result.eventId);
  return { href: `/awards/${result.eventId}` };
}

export async function renameEvent(eventId: number, name: string): Promise<ActionResult> {
  const { group } = await requireAdmin();
  const clean = name.trim().slice(0, MAX_NAME);
  if (!clean) return { error: "Give it a name" };
  await db
    .update(awardEvents)
    .set({ name: clean })
    .where(and(eq(awardEvents.id, eventId), eq(awardEvents.groupId, group.id)));
  refresh(eventId);
  return {};
}

export async function deleteEvent(eventId: number): Promise<ActionResult & { href?: string }> {
  const { group } = await requireAdmin();
  await db.delete(awardEvents).where(and(eq(awardEvents.id, eventId), eq(awardEvents.groupId, group.id)));
  refresh(eventId);
  return { href: "/awards" };
}

// ── Nominations ────────────────────────────────────────────────────────────

async function myCountIn(tx: Tx, categoryId: number, userId: number) {
  const [{ n }] = await tx
    .select({ n: count() })
    .from(awardNominations)
    .innerJoin(awardNominees, eq(awardNominees.id, awardNominations.nomineeId))
    .where(and(eq(awardNominees.categoryId, categoryId), eq(awardNominations.userId, userId)));
  return n;
}

export async function nominate(categoryId: number, key: string): Promise<ActionResult> {
  const { user, group } = await requireMember();
  const result = await db.transaction(async (tx) => {
    const found = await lockCategory(tx, categoryId, group.id);
    if (!found) return { error: "Category not found" };
    const { cat, event } = found;
    if (event.status !== "nominating") return { error: "Nominations are closed" };
    if (!isPoolId(cat.pool)) return { error: "Category not found" };

    const data = await loadPeriodData(group.id, { start: event.periodStart, end: event.periodEnd });
    const entry = buildPool(cat.pool, data).find((e) => e.key === key);
    if (!entry) return { error: "That isn't in this category's pool" };
    if ((await myCountIn(tx, cat.id, user.id)) >= NOMINATIONS_PER_MEMBER) {
      return { error: `You've used all ${NOMINATIONS_PER_MEMBER} nominations here; take one back first` };
    }

    const [nominee] = await tx
      .insert(awardNominees)
      .values({
        categoryId: cat.id,
        key,
        movieId: entry.movieId ?? null,
        personId: entry.personId ?? null,
        userId: entry.userId ?? null,
      })
      .onConflictDoUpdate({ target: [awardNominees.categoryId, awardNominees.key], set: { key } })
      .returning({ id: awardNominees.id });
    await tx.insert(awardNominations).values({ nomineeId: nominee.id, userId: user.id }).onConflictDoNothing();
    return { eventId: event.id };
  });
  if ("error" in result) return result;
  refresh(result.eventId);
  return {};
}

export async function writeIn(categoryId: number, text: string): Promise<ActionResult> {
  const { user, group } = await requireMember();
  const label = text.trim().replace(/\s+/g, " ").slice(0, MAX_WRITE_IN);
  if (!label) return { error: "Write something in first" };
  const result = await db.transaction(async (tx) => {
    const found = await lockCategory(tx, categoryId, group.id);
    if (!found) return { error: "Category not found" };
    const { cat, event } = found;
    if (event.status !== "nominating") return { error: "Nominations are closed" };
    if ((await myCountIn(tx, cat.id, user.id)) >= NOMINATIONS_PER_MEMBER) {
      return { error: `You've used all ${NOMINATIONS_PER_MEMBER} nominations here; take one back first` };
    }
    const key = writeInKey(label);
    // Same write-in from two people (any capitalization) is one nominee; the first spelling sticks.
    const [nominee] = await tx
      .insert(awardNominees)
      .values({ categoryId: cat.id, key, writeIn: label })
      .onConflictDoUpdate({ target: [awardNominees.categoryId, awardNominees.key], set: { key } })
      .returning({ id: awardNominees.id });
    await tx.insert(awardNominations).values({ nomineeId: nominee.id, userId: user.id }).onConflictDoNothing();
    return { eventId: event.id };
  });
  if ("error" in result) return result;
  refresh(result.eventId);
  return {};
}

export async function unnominate(categoryId: number, key: string): Promise<ActionResult> {
  const { user, group } = await requireMember();
  const result = await db.transaction(async (tx) => {
    const found = await lockCategory(tx, categoryId, group.id);
    if (!found) return { error: "Category not found" };
    if (found.event.status !== "nominating") return { error: "Nominations are closed" };
    const nominee = await tx.query.awardNominees.findFirst({
      where: and(eq(awardNominees.categoryId, categoryId), eq(awardNominees.key, key)),
    });
    if (!nominee) return { eventId: found.event.id };
    await tx
      .delete(awardNominations)
      .where(and(eq(awardNominations.nomineeId, nominee.id), eq(awardNominations.userId, user.id)));
    // Nobody left nominating it: it's gone.
    await tx.execute(sql`
      delete from award_nominees n where n.id = ${nominee.id}
        and not exists (select 1 from award_nominations an where an.nominee_id = n.id)`);
    return { eventId: found.event.id };
  });
  if ("error" in result) return result;
  refresh(result.eventId);
  return {};
}

export async function closeNominations(eventId: number): Promise<ActionResult> {
  const { group } = await requireAdmin();
  const error = await db.transaction(async (tx) => {
    const event = await lockEvent(tx, eventId, group.id);
    if (!event) return "Awards not found";
    if (event.status !== "nominating") return "Nominations are already closed";
    await fillBallots(tx, eventId);
    await tx.update(awardEvents).set({ status: "voting" }).where(eq(awardEvents.id, eventId));
    return null;
  });
  if (error) return { error };
  refresh(eventId);
  return {};
}

/** Back to nominations: the ballot is redrawn later, so any votes so far are thrown out. */
export async function reopenNominations(eventId: number): Promise<ActionResult> {
  const { group } = await requireAdmin();
  const error = await db.transaction(async (tx) => {
    const event = await lockEvent(tx, eventId, group.id);
    if (!event) return "Awards not found";
    if (event.status !== "voting") return "Only while voting is open";
    const catIds = (
      await tx.select({ id: awardCategories.id }).from(awardCategories).where(eq(awardCategories.eventId, eventId))
    ).map((c) => c.id);
    if (catIds.length) {
      await tx.delete(ballots).where(inArray(ballots.categoryId, catIds));
      await tx.update(awardNominees).set({ onBallot: false }).where(inArray(awardNominees.categoryId, catIds));
    }
    await tx.update(awardEvents).set({ status: "nominating" }).where(eq(awardEvents.id, eventId));
    return null;
  });
  if (error) return { error };
  refresh(eventId);
  return {};
}

// ── Voting ─────────────────────────────────────────────────────────────────

/** Save this member's ranking in one category (favorite first); an empty one takes it back. */
export async function castBallot(categoryId: number, ranked: number[]): Promise<ActionResult> {
  const { user, group } = await requireMember();
  const result = await db.transaction(async (tx) => {
    const found = await lockCategory(tx, categoryId, group.id);
    if (!found) return { error: "Category not found" };
    if (found.event.status !== "voting") return { error: "Voting is closed" };
    const onBallot = new Set(
      (
        await tx
          .select({ id: awardNominees.id })
          .from(awardNominees)
          .where(and(eq(awardNominees.categoryId, categoryId), eq(awardNominees.onBallot, true)))
      ).map((n) => n.id),
    );
    const clean = [...new Set(ranked.map(Number))].filter((id) => onBallot.has(id));
    if (!clean.length) {
      await tx.delete(ballots).where(and(eq(ballots.categoryId, categoryId), eq(ballots.userId, user.id)));
    } else {
      await tx
        .insert(ballots)
        .values({ categoryId, userId: user.id, rankedNomineeIds: clean })
        .onConflictDoUpdate({ target: [ballots.categoryId, ballots.userId], set: { rankedNomineeIds: clean } });
    }
    return { eventId: found.event.id };
  });
  if ("error" in result) return result;
  refresh(result.eventId);
  return {};
}

export async function closeVoting(eventId: number): Promise<ActionResult> {
  const { group } = await requireAdmin();
  const error = await db.transaction(async (tx) => {
    const event = await lockEvent(tx, eventId, group.id);
    if (!event) return "Awards not found";
    if (event.status !== "voting") return "Voting isn't open";
    await tx.update(awardEvents).set({ status: "revealed", revealStep: 0 }).where(eq(awardEvents.id, eventId));
    return null;
  });
  if (error) return { error };
  refresh(eventId);
  return {};
}

/** Before the show starts, voting can reopen (say, for someone who missed it). */
export async function reopenVoting(eventId: number): Promise<ActionResult> {
  const { group } = await requireAdmin();
  const error = await db.transaction(async (tx) => {
    const event = await lockEvent(tx, eventId, group.id);
    if (!event) return "Awards not found";
    if (event.status !== "revealed" || event.revealStep > 0) return "The show has already started";
    // Another event may have started since; only one can be open.
    const [open] = await tx
      .select({ n: count() })
      .from(awardEvents)
      .where(and(eq(awardEvents.groupId, group.id), sql`${awardEvents.status} <> 'revealed'`));
    if (open.n > 0) return "Another awards is already under way";
    await tx.update(awardEvents).set({ status: "voting" }).where(eq(awardEvents.id, eventId));
    return null;
  });
  if (error) return { error };
  refresh(eventId);
  return {};
}

// ── The live reveal ────────────────────────────────────────────────────────

/** Move the show: everyone's screen follows. */
export async function setRevealStep(eventId: number, step: number): Promise<ActionResult> {
  const { group } = await requireAdmin();
  const event = await db.query.awardEvents.findFirst({
    where: and(eq(awardEvents.id, eventId), eq(awardEvents.groupId, group.id)),
  });
  if (!event) return { error: "Awards not found" };
  if (event.status !== "revealed") return { error: "Close voting first" };
  const [{ n }] = await db
    .select({ n: sql<number>`count(distinct ${awardNominees.categoryId})::int` })
    .from(awardNominees)
    .innerJoin(awardCategories, eq(awardCategories.id, awardNominees.categoryId))
    .where(and(eq(awardCategories.eventId, eventId), eq(awardNominees.onBallot, true)));
  const clamped = Math.max(0, Math.min(finaleStep(n), Math.round(step)));
  await db.update(awardEvents).set({ revealStep: clamped }).where(eq(awardEvents.id, eventId));
  revalidatePath("/", "layout");
  broadcastAwards({ eventId, type: "reveal", step: clamped });
  return {};
}
