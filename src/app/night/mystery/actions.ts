"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { broadcast } from "@/lib/realtime";
import { isMysteryMode, type MysteryMode } from "@/lib/doors-shared";
import type { CycleEvent } from "@/lib/realtime-shared";

type DoorEvent = Extract<CycleEvent, { type: "door" }>;
export type DoorResult = { error?: string; event?: DoorEvent };
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const { cycles, doors, nominations } = schema;

function refresh() {
  revalidatePath("/night", "layout");
  revalidatePath("/movies", "layout");
  revalidatePath("/");
}

async function lockMystery(tx: Tx, cycleId: number, groupId: number) {
  const [cycle] = await tx
    .select()
    .from(cycles)
    .where(and(eq(cycles.id, cycleId), eq(cycles.groupId, groupId)))
    .for("update");
  if (!cycle) return { error: "Round not found" };
  if (cycle.status !== "choosing" || cycle.selector !== "mystery") {
    return { error: "This round isn't a mystery pick" };
  }
  return { cycle };
}

/**
 * Open a door. First tap wins: a door someone else just opened stays theirs.
 * "pick" mode: the movie behind it is the pick. "knockout": it's out, and when one closed
 * door is left, that one is the pick.
 */
export async function openDoor(cycleId: number, number: number): Promise<DoorResult> {
  const { user, group } = await requireMember();

  const result = await db.transaction(async (tx): Promise<DoorResult> => {
    const { cycle, error } = await lockMystery(tx, cycleId, group.id);
    if (!cycle) return { error };
    if (cycle.suggestedMovieId !== null) return { error: "The doors have already chosen" };

    const [door] = await tx
      .select()
      .from(doors)
      .where(and(eq(doors.cycleId, cycleId), eq(doors.number, number)));
    if (!door) return { error: "No such door" };
    if (door.openedAt) return { error: "Someone already opened that door" };

    await tx
      .update(doors)
      .set({ openedBy: user.id, openedAt: new Date() })
      .where(and(eq(doors.cycleId, cycleId), eq(doors.number, number)));

    let done = false;
    if (cycle.selectorMode === "knockout") {
      const opened = await tx
        .select({ n: doors.number })
        .from(doors)
        .where(and(eq(doors.cycleId, cycleId), isNotNull(doors.openedAt)));
      await tx
        .update(nominations)
        .set({ eliminatedRound: opened.length })
        .where(and(eq(nominations.cycleId, cycleId), eq(nominations.movieId, door.movieId)));
      const closed = await tx
        .select({ movieId: doors.movieId })
        .from(doors)
        .where(and(eq(doors.cycleId, cycleId), isNull(doors.openedAt)));
      if (closed.length === 1) {
        await tx
          .update(cycles)
          .set({ suggestedMovieId: closed[0].movieId })
          .where(eq(cycles.id, cycleId));
        done = true;
      }
    } else {
      // The chosen door wins; every other movie is out.
      await tx
        .update(nominations)
        .set({ eliminatedRound: 1 })
        .where(and(eq(nominations.cycleId, cycleId), ne(nominations.movieId, door.movieId)));
      await tx.update(cycles).set({ suggestedMovieId: door.movieId }).where(eq(cycles.id, cycleId));
      done = true;
    }

    return {
      event: { type: "door", cycleId, door: number, movieId: door.movieId, done, by: user.name },
    };
  });

  if (result.event) {
    refresh();
    broadcast(result.event);
  }
  return result;
}

/** Close the last door opened again. */
export async function undoDoor(cycleId: number): Promise<{ error?: string }> {
  const { user, group } = await requireMember();
  const error = await db.transaction(async (tx) => {
    const { cycle, error } = await lockMystery(tx, cycleId, group.id);
    if (!cycle) return error;
    const [last] = await tx
      .select()
      .from(doors)
      .where(and(eq(doors.cycleId, cycleId), isNotNull(doors.openedAt)))
      .orderBy(desc(doors.openedAt))
      .limit(1);
    if (!last) return "Nothing to undo";
    await tx
      .update(doors)
      .set({ openedBy: null, openedAt: null })
      .where(and(eq(doors.cycleId, cycleId), eq(doors.number, last.number)));
    // Knockout: that movie is back in. Pick mode: everyone is back in.
    await tx
      .update(nominations)
      .set({ eliminatedRound: null })
      .where(
        cycle.selectorMode === "knockout"
          ? and(eq(nominations.cycleId, cycleId), eq(nominations.movieId, last.movieId))
          : eq(nominations.cycleId, cycleId),
      );
    await tx.update(cycles).set({ suggestedMovieId: null }).where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "undo", cycleId, by: user.name });
  return {};
}

/** Choose how the doors decide. Only before the first door is opened. */
export async function setMysteryMode(
  cycleId: number,
  mode: MysteryMode,
): Promise<{ error?: string }> {
  const { user, group } = await requireMember();
  if (!isMysteryMode(mode)) return { error: "Unknown mode" };
  const error = await db.transaction(async (tx) => {
    const { cycle, error } = await lockMystery(tx, cycleId, group.id);
    if (!cycle) return error;
    const [opened] = await tx
      .select({ n: doors.number })
      .from(doors)
      .where(and(eq(doors.cycleId, cycleId), isNotNull(doors.openedAt)))
      .limit(1);
    if (opened) return "A door is already open";
    await tx.update(cycles).set({ selectorMode: mode }).where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  refresh();
  broadcast({ type: "status", cycleId, by: user.name });
  return {};
}
