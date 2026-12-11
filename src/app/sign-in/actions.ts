"use server";

/**
 * Signing in without a proxy (AUTH_MODE=invite): setting up the group, joining with the
 * invite link, and personal sign-in links for a member's other devices.
 */
import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { authMode, getCurrentUser, placeholderEmail, startSession } from "@/lib/auth";
import { getGroup, newInviteCode, requireMember } from "@/lib/group";
import { disconnectUser } from "@/lib/realtime";

function requireInviteMode() {
  if (authMode() !== "invite") throw new Error("Only when AUTH_MODE=invite");
}

function nameFrom(formData: FormData, field: string, max: number) {
  return String(formData.get(field) ?? "")
    .trim()
    .slice(0, max);
}

function newSignInToken() {
  return randomBytes(18).toString("base64url");
}

/** First visit: you name yourself and the group, and become its admin. */
export async function setUpGroup(formData: FormData) {
  requireInviteMode();
  const name = nameFrom(formData, "name", 40);
  const groupName = nameFrom(formData, "group", 60);
  if (!name || !groupName) return;

  const userId = await db.transaction(async (tx) => {
    // Transactions run one at a time, so only one first-run attempt can create the group.
    if (await tx.query.groups.findFirst()) return null;
    const [user] = await tx
      .insert(schema.users)
      .values({ email: placeholderEmail(), name })
      .returning();
    const [group] = await tx
      .insert(schema.groups)
      .values({ name: groupName, inviteCode: newInviteCode() })
      .returning();
    await tx
      .insert(schema.groupMembers)
      .values({ groupId: group.id, userId: user.id, role: "admin" });
    return user.id;
  });
  if (userId) await startSession(userId);
  redirect("/");
}

/** Opening the invite link on a browser that isn't signed in: pick a name, and you're in. */
export async function joinWithName(code: string, formData: FormData) {
  requireInviteMode();
  if (await getCurrentUser()) redirect(`/join/${code}`);
  const name = nameFrom(formData, "name", 40);
  if (!name) return;
  const group = await getGroup();
  if (!group || group.inviteCode !== code) redirect(`/join/${code}`);

  const user = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(schema.users)
      .values({ email: placeholderEmail(), name })
      .returning();
    await tx
      .insert(schema.groupMembers)
      .values({ groupId: group.id, userId: user.id, role: "member" });
    return user;
  });
  await startSession(user.id);
  redirect("/");
}

/** Opening your personal sign-in link: this browser becomes you. */
export async function signInWithLink(token: string) {
  requireInviteMode();
  const user = await db.query.users.findFirst({ where: eq(schema.users.signInToken, token) });
  if (!user) redirect(`/sign-in/${token}`);
  await startSession(user.id);
  redirect("/");
}

/** Settings: make your personal sign-in link, the first time you ask for it. */
export async function makeSignInLink() {
  requireInviteMode();
  const { user } = await requireMember();
  await db
    .update(schema.users)
    .set({ signInToken: newSignInToken() })
    .where(eq(schema.users.id, user.id));
  revalidatePath("/settings");
}

/**
 * Settings: a new sign-in link, and every other device signed out (for a link that got
 * out, or a lost phone). This browser stays signed in.
 */
export async function resetSignInLink() {
  requireInviteMode();
  const { user } = await requireMember();
  await db
    .update(schema.users)
    .set({
      signInToken: newSignInToken(),
      sessionVersion: sql`${schema.users.sessionVersion} + 1`,
    })
    .where(eq(schema.users.id, user.id));
  await startSession(user.id);
  disconnectUser(user.id);
  revalidatePath("/settings");
}
