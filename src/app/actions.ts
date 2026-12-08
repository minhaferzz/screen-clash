"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getGroup, newInviteCode, requireAdmin, requireMember } from "@/lib/group";
import { NOMINATION_CAP_MAX, NOMINATION_CAP_MIN } from "@/lib/cycles";
import { SELECTOR_LIST, isFamily } from "@/lib/selectors";

/** First person to arrive creates the group and becomes its admin. */
export async function createGroup(formData: FormData) {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 60);
  if (!name) return;

  await db.transaction(async (tx) => {
    // Serialize concurrent first-run attempts; only one group may ever be created.
    await tx.execute("lock table groups in exclusive mode");
    if (await tx.query.groups.findFirst()) return;
    const [group] = await tx
      .insert(schema.groups)
      .values({ name, inviteCode: newInviteCode() })
      .returning();
    await tx
      .insert(schema.groupMembers)
      .values({ groupId: group.id, userId: user.id, role: "admin" });
  });
  redirect("/");
}

export async function joinGroup(code: string) {
  const user = await requireUser();
  const group = await getGroup();
  if (!group || group.inviteCode !== code) redirect("/");
  await db
    .insert(schema.groupMembers)
    .values({ groupId: group.id, userId: user.id, role: "member" })
    .onConflictDoNothing();
  redirect("/");
}

export async function regenerateInvite() {
  const { group } = await requireAdmin();
  await db
    .update(schema.groups)
    .set({ inviteCode: newInviteCode() })
    .where(eq(schema.groups.id, group.id));
  revalidatePath("/", "layout");
}

export async function updateMyName(formData: FormData) {
  const { user } = await requireMember();
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 40);
  if (!name) return;
  await db.update(schema.users).set({ name }).where(eq(schema.users.id, user.id));
  revalidatePath("/", "layout");
}

/** Admin: how many movies each member may nominate per round. */
export async function updateNominationCap(formData: FormData) {
  const { group } = await requireAdmin();
  const cap = Number(formData.get("cap"));
  if (!Number.isInteger(cap) || cap < NOMINATION_CAP_MIN || cap > NOMINATION_CAP_MAX) return;
  await db.update(schema.groups).set({ nominationCap: cap }).where(eq(schema.groups.id, group.id));
  revalidatePath("/", "layout");
}

/** Admin: rename the group. Same 60-character limit as when it's created. */
export async function updateGroupName(formData: FormData) {
  const { group } = await requireAdmin();
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 60);
  if (!name) return;
  await db.update(schema.groups).set({ name }).where(eq(schema.groups.id, group.id));
  revalidatePath("/", "layout");
}

/**
 * Admin: how the group picks its movie. The kind of game the picker opens on, and which
 * games Surprise me may draw (the form sends the ones that are ticked).
 */
export async function updatePickingSettings(formData: FormData) {
  const { group } = await requireAdmin();
  const family = formData.get("family");
  const allowed = formData.getAll("surprise").map(String);
  await db
    .update(schema.groups)
    .set({
      defaultFamily: isFamily(family) ? family : null,
      surpriseExcluded: SELECTOR_LIST.filter((s) => !allowed.includes(s.id)).map((s) => s.id),
    })
    .where(eq(schema.groups.id, group.id));
  revalidatePath("/", "layout");
}
