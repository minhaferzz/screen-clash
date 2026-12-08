"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { and, asc, count, desc, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { nightHasCome, todayIso } from "@/lib/night-dates";
import { cacheMovie } from "@/lib/movies";
import { broadcast } from "@/lib/realtime";
import type { CycleEvent } from "@/lib/realtime-shared";
import {
  SELECTORS,
  isFamily,
  isSelectorId,
  selectorOf,
  surprisePool,
  type Family,
  type SelectorId,
} from "@/lib/selectors";
import { createBracket } from "@/lib/bracket";
import { createDoors } from "@/lib/doors";
import { ROUND_COOLDOWN_MS } from "@/lib/game-timing";
import { RACE_HEAT, finalOrder, finalVariant } from "@/lib/race-shared";

export type ActionResult = { error?: string };

/**
 * Exit animations the server picks from. Violent ones are cartoon violence; viewers who
 * turn them off see a family-friendly exit instead (see VIOLENT_EXITS in the spinner).
 */
const VARIANTS = [
  "burn",
  "shatter",
  "rejected",
  "projector",
  "trapdoor",
  "anvil",
  "abducted",
  "sniped",
  "guillotine",
  "dynamite",
  // Arcade finishers (also violent)
  "uppercut",
  "freeze",
  "fireball",
  "groundpound",
  // Video game exits (family-friendly)
  "gameover",
  "shotdown",
  "glitch",
  "bricks",
];

/** Hot potato: the fuse jumps between this many and HOPS_MIN + HOPS_SPREAD - 1 times. */
const HOPS_MIN = 9;
const HOPS_SPREAD = 6;

const { cycles, nominations, spins } = schema;

function refresh() {
  revalidatePath("/night", "layout");
  revalidatePath("/movies", "layout"); // the group bar on movie pages
  revalidatePath("/");
}

async function lockCycle(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  cycleId: number,
  groupId: number,
) {
  const [cycle] = await tx
    .select()
    .from(cycles)
    .where(and(eq(cycles.id, cycleId), eq(cycles.groupId, groupId)))
    .for("update");
  return cycle;
}

// ── Nominations ────────────────────────────────────────────────────────────

export async function nominate(cycleId: number, tmdbId: number): Promise<ActionResult> {
  const { user, group } = await requireMember();
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) return { error: "Bad movie id" };
  const movieId = await cacheMovie(tmdbId);

  const error = await db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId, group.id);
    if (!cycle) return "Round not found";
    if (cycle.status !== "nominating") return "Nominations are closed for this round";

    const [{ n }] = await tx
      .select({ n: count() })
      .from(nominations)
      .where(and(eq(nominations.cycleId, cycleId), eq(nominations.userId, user.id)));
    // Read the cap inside the transaction so a just-changed setting applies.
    const [{ cap }] = await tx
      .select({ cap: schema.groups.nominationCap })
      .from(schema.groups)
      .where(eq(schema.groups.id, group.id));
    if (n >= cap) return `You've used all ${cap} of your nominations`;

    const inserted = await tx
      .insert(nominations)
      .values({ cycleId, movieId, userId: user.id })
      .onConflictDoNothing()
      .returning({ id: nominations.id });
    if (!inserted.length) return "Someone already nominated that one";
    return null;
  });
  if (error) return { error };

  refresh();
  broadcast({ type: "nominations", cycleId });
  return {};
}

export async function withdrawNomination(nominationId: number): Promise<ActionResult> {
  const { user, group, role } = await requireMember();
  const nom = await db.query.nominations.findFirst({ where: eq(nominations.id, nominationId) });
  if (!nom) return { error: "Nomination not found" };
  if (nom.userId !== user.id && role !== "admin") return { error: "That's not your nomination" };

  const error = await db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, nom.cycleId, group.id);
    if (!cycle) return "Round not found";
    if (cycle.status !== "nominating") return "Nominations are closed for this round";
    await tx.delete(nominations).where(eq(nominations.id, nominationId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "nominations", cycleId: nom.cycleId });
  return {};
}

// ── Closing nominations ────────────────────────────────────────────────────

/**
 * Close nominations and choose how this round picks its movie. Anyone can do it; the
 * selector's page is where the show happens.
 */
export async function startChoosing(
  cycleId: number,
  selector: SelectorId,
): Promise<ActionResult & { href?: string }> {
  const { user, group } = await requireMember();
  if (!isSelectorId(selector)) return { error: "Unknown selector" };

  const error = await db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId, group.id);
    if (!cycle) return "Round not found";
    if (cycle.status === "choosing" && cycle.selector === selector) return null; // already on
    if (cycle.status !== "nominating") return "Nominations are already closed";
    const [{ n }] = await tx
      .select({ n: count() })
      .from(nominations)
      .where(eq(nominations.cycleId, cycleId));
    if (n < 2) return "Need at least two nominees";
    await tx.update(cycles).set({ status: "choosing", selector }).where(eq(cycles.id, cycleId));
    if (selector === "headToHead") {
      // Two nominees make a bracket that's just the final.
      await createBracket(tx, cycleId);
    } else if (selector === "mystery") {
      await createDoors(tx, cycleId);
      await tx.update(cycles).set({ selectorMode: "pick" }).where(eq(cycles.id, cycleId));
    } else if (selector === "race") {
      await tx.update(cycles).set({ selectorMode: "heats" }).where(eq(cycles.id, cycleId));
    }
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "status", cycleId, by: user.name });
  return { href: SELECTORS[selector].href };
}

/** Surprise me: the server draws a game from the family, then starts it. */
export async function startSurprise(
  cycleId: number,
  family: Family,
): Promise<ActionResult & { href?: string; selector?: SelectorId }> {
  const { group } = await requireMember();
  if (!isFamily(family)) return { error: "Unknown kind of game" };
  const pool = surprisePool(family, group.surpriseExcluded);
  if (!pool.length) return { error: "Surprise me has no games to draw from" };
  const selector = pool[randomInt(pool.length)].id;
  const out = await startChoosing(cycleId, selector);
  return out.error ? out : { ...out, selector };
}

// ── Spinner ────────────────────────────────────────────────────────────────

export type SpinResult = ActionResult & { event?: Extract<CycleEvent, { type: "spin" }> };

/** A fair shuffle, using the server's crypto randomness. */
function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * One knockout round of a chance game (the wheel, the race, prize drop, hot potato): the server picks which
 * nominee is out and every screen animates the same result. Rounds are stored as spins,
 * whichever game played them, so undo, re-spin and reset work for all of them.
 */
export async function spin(cycleId: number): Promise<SpinResult> {
  const { user, group } = await requireMember();

  const result = await db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId, group.id);
    if (!cycle) return { error: "Round not found" };
    if (cycle.status === "nominating") return { error: "Close nominations first" };
    if (cycle.status !== "choosing") return { error: "This round's movie is already locked in" };
    if (!isSelectorId(cycle.selector) || SELECTORS[cycle.selector].family !== "chance") {
      return { error: "This round isn't a game of chance" };
    }

    const [last] = await tx
      .select()
      .from(spins)
      .where(and(eq(spins.cycleId, cycleId), eq(spins.undone, false)))
      .orderBy(desc(spins.round))
      .limit(1);
    if (last && Date.now() - last.createdAt.getTime() < ROUND_COOLDOWN_MS) {
      const noun = selectorOf(cycle).noun;
      return { error: `${noun[0].toUpperCase()}${noun.slice(1)} is still going!` };
    }

    const left = await tx
      .select({ id: nominations.id, movieId: nominations.movieId })
      .from(nominations)
      .where(and(eq(nominations.cycleId, cycleId), isNull(nominations.eliminatedRound)))
      .orderBy(asc(nominations.id));
    if (left.length < 2) return { error: "Need at least two movies on the wheel" };

    const round = (last?.round ?? 0) + 1;
    // Who's out, in order. One big race knocks out everyone but the winner at once,
    // last place first; every other game knocks out one.
    let out: typeof left;
    let variant: string;
    if (cycle.selector === "race" && cycle.selectorMode === "final") {
      const order = shuffle(left); // finishing order, winner first
      out = order.slice(1).reverse();
      variant = finalVariant(order.map((l) => l.movieId));
    } else {
      out = [left[randomInt(left.length)]];
      // The wheel: which exit animation. Hot potato: how many times the fuse jumps.
      // Prize drop and heats: nothing more (their moves come from the round's id).
      variant =
        cycle.selector === "hotPotato"
          ? `hops:${HOPS_MIN + randomInt(HOPS_SPREAD)}`
          : cycle.selector === "prizeDrop"
            ? "drop"
            : cycle.selector === "race"
              ? RACE_HEAT
              : VARIANTS[randomInt(VARIANTS.length)];
    }

    const ids: number[] = [];
    for (const [i, loser] of out.entries()) {
      await tx
        .update(nominations)
        .set({ eliminatedRound: round + i })
        .where(eq(nominations.id, loser.id));
      const [row] = await tx
        .insert(spins)
        .values({
          cycleId,
          round: round + i,
          eliminatedMovieId: loser.movieId,
          animationVariant: variant,
        })
        .returning({ id: spins.id });
      ids.push(row.id);
    }
    const loser = out[0];

    const survivors = left.filter((l) => !out.includes(l));
    await tx
      .update(cycles)
      .set({ suggestedMovieId: survivors.length === 1 ? survivors[0].movieId : null })
      .where(eq(cycles.id, cycleId));

    const event: Extract<CycleEvent, { type: "spin" }> = {
      type: "spin",
      cycleId,
      spinId: ids[0],
      round,
      eliminatedMovieId: loser.movieId,
      wheel: left.map((l) => l.movieId),
      variant,
      by: user.name,
    };
    return { event };
  });

  if (result.event) {
    refresh();
    broadcast(result.event);
  }
  return result;
}

async function undoLastSpin(cycleId: number, groupId: number): Promise<string | null> {
  return db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId, groupId);
    if (!cycle) return "Round not found";
    if (cycle.status !== "choosing") return "Nothing to undo";
    const [last] = await tx
      .select()
      .from(spins)
      .where(and(eq(spins.cycleId, cycleId), eq(spins.undone, false)))
      .orderBy(desc(spins.round))
      .limit(1);
    if (!last) return "Nothing to undo";

    // One big race is undone as a whole.
    const batch = finalOrder(last.animationVariant ?? "")
      ? await tx
          .select()
          .from(spins)
          .where(
            and(
              eq(spins.cycleId, cycleId),
              eq(spins.undone, false),
              eq(spins.animationVariant, last.animationVariant ?? ""),
            ),
          )
      : [last];
    await tx
      .update(spins)
      .set({ undone: true })
      .where(
        inArray(
          spins.id,
          batch.map((b) => b.id),
        ),
      );
    await tx
      .update(nominations)
      .set({ eliminatedRound: null })
      .where(
        and(
          eq(nominations.cycleId, cycleId),
          inArray(
            nominations.movieId,
            batch.map((b) => b.eliminatedMovieId),
          ),
        ),
      );
    await tx.update(cycles).set({ suggestedMovieId: null }).where(eq(cycles.id, cycleId));
    return null;
  });
}

/** Bring the last eliminated movie back onto the wheel. */
export async function undoSpin(cycleId: number): Promise<ActionResult> {
  const { user, group } = await requireMember();
  const error = await undoLastSpin(cycleId, group.id);
  if (error) return { error };
  refresh();
  broadcast({ type: "undo", cycleId, by: user.name });
  return {};
}

/** Undo the last round and spin it again. */
export async function respin(cycleId: number): Promise<SpinResult> {
  const { user, group } = await requireMember();
  const error = await undoLastSpin(cycleId, group.id);
  if (error) return { error };
  broadcast({ type: "undo", cycleId, by: user.name });
  // The undone spin no longer counts toward the cooldown, so this can go right away.
  return spin(cycleId);
}

/** Undo the whole selector: every nominee back in, nominations open again. */
export async function resetRound(cycleId: number): Promise<ActionResult> {
  const { user, group } = await requireMember();
  const error = await db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId, group.id);
    if (!cycle) return "Round not found";
    if (cycle.status !== "choosing" && cycle.status !== "nominating") {
      return "Unlock the pick first";
    }
    await tx.update(spins).set({ undone: true }).where(eq(spins.cycleId, cycleId));
    await tx.delete(schema.matchups).where(eq(schema.matchups.cycleId, cycleId));
    await tx.delete(schema.doors).where(eq(schema.doors.cycleId, cycleId));
    await tx
      .update(nominations)
      .set({ eliminatedRound: null })
      .where(eq(nominations.cycleId, cycleId));
    await tx
      .update(cycles)
      .set({ status: "nominating", selector: null, suggestedMovieId: null })
      .where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "reset", cycleId, by: user.name });
  return {};
}

// ── Lock-in ────────────────────────────────────────────────────────────────

/**
 * Decide what we're actually watching. The spinner only suggests: any nominee, or any
 * movie at all (by TMDB id), can be locked in.
 */
export async function lockIn(
  cycleId: number,
  pick: { movieId?: number; tmdbId?: number },
  reason: string,
  watchDate: string,
): Promise<ActionResult> {
  const { user, group } = await requireMember();

  let movieId = pick.movieId;
  if (!movieId && pick.tmdbId) {
    if (!Number.isInteger(pick.tmdbId) || pick.tmdbId <= 0) return { error: "Bad movie id" };
    movieId = await cacheMovie(pick.tmdbId);
  }
  if (!movieId || !Number.isInteger(movieId)) return { error: "Pick a movie" };
  const movie = await db.query.movies.findFirst({ where: eq(schema.movies.id, movieId) });
  if (!movie) return { error: "Movie not found" };
  const date = /^\d{4}-\d{2}-\d{2}$/.test(watchDate) ? watchDate : null;

  const error = await db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId, group.id);
    if (!cycle) return "Round not found";
    if (cycle.status === "watched") return "This round is already over";
    const overridden = cycle.suggestedMovieId !== null && cycle.suggestedMovieId !== movieId;
    const skipped = cycle.suggestedMovieId === null;
    await tx
      .update(cycles)
      .set({
        status: "scheduled",
        winnerMovieId: movieId,
        overrideReason: overridden || skipped ? reason.trim().slice(0, 200) || null : null,
        watchDate: date ?? cycle.watchDate,
      })
      .where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "status", cycleId, by: user.name });
  return {};
}

/** Undo a lock-in and go back to the selector (or to nominations, if none was used). */
export async function unlock(cycleId: number): Promise<ActionResult> {
  const { user, group } = await requireMember();
  const error = await db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId, group.id);
    if (!cycle) return "Round not found";
    if (cycle.status !== "scheduled") return "Nothing is locked in";
    await tx
      .update(cycles)
      .set({
        status: cycle.selector ? "choosing" : "nominating",
        winnerMovieId: null,
        overrideReason: null,
      })
      .where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "status", cycleId, by: user.name });
  return {};
}

/**
 * We watched it. Closes the round; the next visit opens a new one. Anyone can, once the
 * night has come, so nobody waits on an admin; admins can any time.
 */
export async function markWatched(cycleId: number): Promise<ActionResult> {
  const { user, group, role } = await requireMember();
  const error = await db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId, group.id);
    if (!cycle) return "Round not found";
    if (cycle.status !== "scheduled") return "Lock in a movie first";
    if (role !== "admin" && !nightHasCome(cycle.watchDate)) {
      return "You can mark it watched on the night";
    }
    await tx
      .update(cycles)
      .set({
        status: "watched",
        watchDate: cycle.watchDate ?? todayIso(),
      })
      .where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "status", cycleId, by: user.name });
  return {};
}

/** Set (or clear) the date of the movie night we're working toward. */
export async function setNightDate(
  cycleId: number,
  watchDate: string | null,
): Promise<ActionResult> {
  const { user, group } = await requireMember();
  if (watchDate !== null && !/^\d{4}-\d{2}-\d{2}$/.test(watchDate)) return { error: "Bad date" };
  const error = await db.transaction(async (tx) => {
    const cycle = await lockCycle(tx, cycleId, group.id);
    if (!cycle) return "Round not found";
    if (cycle.status === "watched") return "This movie night is over";
    await tx.update(cycles).set({ watchDate }).where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "status", cycleId, by: user.name });
  return {};
}
