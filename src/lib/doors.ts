import "server-only";
import { randomInt } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { DoorView } from "./doors-shared";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const { doors, nominations, users } = schema;

/** Put every nominee behind a numbered door, shuffled. */
export async function createDoors(tx: Tx, cycleId: number) {
  const noms = await tx
    .select({ movieId: nominations.movieId })
    .from(nominations)
    .where(eq(nominations.cycleId, cycleId));
  const ids = noms.map((n) => n.movieId);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  await tx.delete(doors).where(eq(doors.cycleId, cycleId));
  await tx.insert(doors).values(ids.map((movieId, i) => ({ cycleId, number: i + 1, movieId })));
}

/**
 * The doors for the page. Behind a closed door stays secret (it isn't sent to the
 * browser at all) until the game is over.
 */
export async function getDoors(cycleId: number, over: boolean): Promise<DoorView[]> {
  const rows = await db
    .select({
      number: doors.number,
      movieId: doors.movieId,
      openedAt: doors.openedAt,
      openedBy: users.name,
    })
    .from(doors)
    .leftJoin(users, eq(users.id, doors.openedBy))
    .where(eq(doors.cycleId, cycleId))
    .orderBy(asc(doors.number));
  return rows.map((d) => ({
    number: d.number,
    movieId: d.openedAt || over ? d.movieId : null,
    open: d.openedAt !== null,
    openedBy: d.openedBy,
  }));
}
