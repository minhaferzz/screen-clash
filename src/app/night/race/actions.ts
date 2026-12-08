"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";
import { broadcast } from "@/lib/realtime";
import { isRaceMode, type RaceMode } from "@/lib/race-shared";

const { cycles, spins } = schema;

/** Heats or one big race. Only before the first race is run. */
export async function setRaceMode(cycleId: number, mode: RaceMode): Promise<{ error?: string }> {
  const { user, group } = await requireMember();
  if (!isRaceMode(mode)) return { error: "Unknown mode" };
  const error = await db.transaction(async (tx) => {
    const [cycle] = await tx
      .select()
      .from(cycles)
      .where(and(eq(cycles.id, cycleId), eq(cycles.groupId, group.id)))
      .for("update");
    if (!cycle) return "Round not found";
    if (cycle.status !== "choosing" || cycle.selector !== "race") return "This round isn't a race";
    const [run] = await tx
      .select({ id: spins.id })
      .from(spins)
      .where(and(eq(spins.cycleId, cycleId), eq(spins.undone, false)))
      .limit(1);
    if (run) return "The race has already started";
    await tx.update(cycles).set({ selectorMode: mode }).where(eq(cycles.id, cycleId));
    return null;
  });
  if (error) return { error };
  revalidatePath("/night", "layout");
  broadcast({ type: "status", cycleId, by: user.name });
  return {};
}
