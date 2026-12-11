"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getGroup, newInviteCode, requireAdmin, requireMember } from "@/lib/group";
import { NOMINATION_CAP_MAX, NOMINATION_CAP_MIN } from "@/lib/cycles";
import { SELECTOR_LIST, isFamily } from "@/lib/selectors";
import { avatarPath, toAvatar } from "@/lib/avatar";
import { disconnectUser } from "@/lib/realtime";

/** First person to arrive creates the group and becomes its admin. */
export async function createGroup(formData: FormData) {
  const user = await requireUser();
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 60);
  if (!name) return;

  await db.transaction(async (tx) => {
    // Transactions run one at a time, so only one first-run attempt can create the group.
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

/** Your photo: shrunk to a small square and saved in the database. */
export async function uploadAvatar(formData: FormData): Promise<{ error?: string }> {
  const { user } = await requireMember();
  const file = formData.get("photo");
  if (!(file instanceof File)) return { error: "Pick a photo first" };
  const image = await toAvatar(file);
  if (!image) return { error: "That doesn't look like a photo we can use. Try a JPEG or PNG." };

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .insert(schema.avatars)
      .values({ userId: user.id, image, updatedAt: now })
      .onConflictDoUpdate({ target: schema.avatars.userId, set: { image, updatedAt: now } });
    await tx
      .update(schema.users)
      .set({ avatarUrl: avatarPath(user.id, now.getTime()) })
      .where(eq(schema.users.id, user.id));
  });
  revalidatePath("/", "layout");
  return {};
}

/** Back to initials. */
export async function removeAvatar() {
  const { user } = await requireMember();
  await db.transaction(async (tx) => {
    await tx.delete(schema.avatars).where(eq(schema.avatars.userId, user.id));
    await tx.update(schema.users).set({ avatarUrl: null }).where(eq(schema.users.id, user.id));
  });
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

/**
 * Admin: make a member an admin, or not. There's always at least one admin, so the last
 * one can't step down (or be stepped down).
 */
export async function setMemberRole(
  userId: number,
  role: "admin" | "member",
): Promise<{ error?: string }> {
  const { group } = await requireAdmin();
  const { groupMembers } = schema;
  const error = await db.transaction(async (tx) => {
    // Transactions run one at a time, so two admins stepping down at once can't leave none.
    const rows = await tx
      .select({ userId: groupMembers.userId, role: groupMembers.role })
      .from(groupMembers)
      .where(eq(groupMembers.groupId, group.id));
    const target = rows.find((r) => r.userId === userId);
    if (!target) return "They're not in the group";
    if (target.role === role) return null;
    if (role === "member" && rows.filter((r) => r.role === "admin").length <= 1) {
      return "The group needs at least one admin";
    }
    await tx
      .update(groupMembers)
      .set({ role })
      .where(and(eq(groupMembers.groupId, group.id), eq(groupMembers.userId, userId)));
    return null;
  });
  if (error) return { error };
  revalidatePath("/", "layout");
  return {};
}

/**
 * Admin: take someone out of the group (not yourself). What they nominated, voted and rated
 * stays. They're signed out too when AUTH_MODE=invite; to keep them from coming back, reset
 * the invite link as well.
 */
export async function removeMember(userId: number): Promise<{ error?: string }> {
  const { group, user } = await requireAdmin();
  if (userId === user.id) return { error: "You can't remove yourself" };
  const error = await db.transaction(async (tx) => {
    const rows = await tx
      .select({ userId: schema.groupMembers.userId, role: schema.groupMembers.role })
      .from(schema.groupMembers)
      .where(eq(schema.groupMembers.groupId, group.id));
    const me = rows.find((r) => r.userId === user.id);
    if (me?.role !== "admin") return "Admins only";
    const target = rows.find((r) => r.userId === userId);
    if (!target) return null;
    if (target.role === "admin" && rows.filter((r) => r.role === "admin").length <= 1) {
      return "The group needs at least one admin";
    }
    await tx
      .delete(schema.groupMembers)
      .where(and(eq(schema.groupMembers.groupId, group.id), eq(schema.groupMembers.userId, userId)));
    await tx
      .update(schema.users)
      .set({ signInToken: null, sessionVersion: sql`${schema.users.sessionVersion} + 1` })
      .where(eq(schema.users.id, userId));
    return null;
  });
  if (error) return { error };
  disconnectUser(userId);
  revalidatePath("/", "layout");
  return {};
}

/** Anyone in the group can rename it (the chaos is the charm). Same 60-character limit as when it's created. */
export async function updateGroupName(formData: FormData) {
  const { group } = await requireMember();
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
      defaultFamily: isFamily(family) ? family : "chance",
      surpriseExcluded: SELECTOR_LIST.filter((s) => !allowed.includes(s.id)).map((s) => s.id),
    })
    .where(eq(schema.groups.id, group.id));
  revalidatePath("/", "layout");
}
