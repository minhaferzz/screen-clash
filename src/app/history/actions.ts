"use server";

import { revalidatePath } from "next/cache";
import { and, eq, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireMember } from "@/lib/group";

export type ActionResult = { error?: string; ok?: boolean };

const { cycles, reviews, attendance } = schema;

async function nightFor(cycleId: number, groupId: number) {
  return db.query.cycles.findFirst({
    where: and(
      eq(cycles.id, cycleId),
      eq(cycles.groupId, groupId),
      or(eq(cycles.status, "scheduled"), eq(cycles.status, "watched")),
    ),
  });
}

function refresh(cycleId: number) {
  revalidatePath(`/history/${cycleId}`);
  revalidatePath("/history");
  revalidatePath("/stats");
  revalidatePath("/movies", "layout");
}

/** Save (or update) your rating and notes for a movie night. */
export async function saveReview(cycleId: number, formData: FormData): Promise<ActionResult> {
  const { user, group } = await requireMember();
  const cycle = await nightFor(cycleId, group.id);
  if (!cycle?.winnerMovieId) return { error: "That movie night doesn't exist" };

  const ratingRaw = String(formData.get("rating") ?? "");
  const rating = ratingRaw ? Number(ratingRaw) : null;
  if (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 10)) {
    return { error: "Rating must be 1–10" };
  }
  const notes =
    String(formData.get("notes") ?? "")
      .trim()
      .slice(0, 2000) || null;
  const favQuote =
    String(formData.get("favQuote") ?? "")
      .trim()
      .slice(0, 300) || null;
  const favRaw = String(formData.get("favPersonId") ?? "");
  let favPersonId: number | null = favRaw ? Number(favRaw) : null;
  if (favPersonId !== null) {
    // Must be someone credited on this movie.
    const credit = await db.query.movieCredits.findFirst({
      where: and(
        eq(schema.movieCredits.movieId, cycle.winnerMovieId),
        eq(schema.movieCredits.personId, favPersonId),
      ),
    });
    if (!credit) favPersonId = null;
  }
  if (rating === null && !notes && !favQuote && favPersonId === null) {
    return { error: "Add a rating or a note first" };
  }

  const values = {
    cycleId,
    movieId: cycle.winnerMovieId,
    userId: user.id,
    rating,
    notes,
    favPersonId,
    favQuote,
    updatedAt: new Date(),
  };
  await db.transaction(async (tx) => {
    await tx
      .insert(reviews)
      .values(values)
      .onConflictDoUpdate({ target: [reviews.cycleId, reviews.userId], set: values });
    // Reviewing it means you watched it.
    await tx
      .insert(attendance)
      .values({ cycleId, userId: user.id, present: true })
      .onConflictDoUpdate({
        target: [attendance.cycleId, attendance.userId],
        set: { present: true },
      });
  });
  refresh(cycleId);
  return { ok: true };
}

/** Check yourself (or, for admins, anyone) in or out of a movie night. */
export async function setAttendance(
  cycleId: number,
  userId: number,
  present: boolean,
): Promise<ActionResult> {
  const { user, group, role } = await requireMember();
  if (userId !== user.id && role !== "admin") return { error: "Only admins can mark others" };
  const cycle = await nightFor(cycleId, group.id);
  if (!cycle) return { error: "That movie night doesn't exist" };
  const member = await db.query.groupMembers.findFirst({
    where: and(eq(schema.groupMembers.groupId, group.id), eq(schema.groupMembers.userId, userId)),
  });
  if (!member) return { error: "Not a member" };

  await db
    .insert(attendance)
    .values({ cycleId, userId, present })
    .onConflictDoUpdate({ target: [attendance.cycleId, attendance.userId], set: { present } });
  refresh(cycleId);
  return { ok: true };
}
