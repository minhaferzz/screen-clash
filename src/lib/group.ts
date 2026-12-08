import "server-only";
import { cache } from "react";
import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema } from "@/db";
import { requireUser, type CurrentUser } from "./auth";

export type Membership = {
  user: CurrentUser;
  group: typeof schema.groups.$inferSelect;
  role: "admin" | "member";
};

/** The app hosts a single group. Returns it, or null before anyone has created it. */
export const getGroup = cache(async () => {
  return (await db.query.groups.findFirst({ orderBy: asc(schema.groups.id) })) ?? null;
});

export const getMembership = cache(async (): Promise<Membership | null> => {
  const user = await requireUser();
  const group = await getGroup();
  if (!group) return null;
  const row = await db.query.groupMembers.findFirst({
    where: (m, { and }) => and(eq(m.groupId, group.id), eq(m.userId, user.id)),
  });
  return row ? { user, group, role: row.role } : null;
});

/** For pages and actions that need a group member; non-members go to the home page. */
export async function requireMember(): Promise<Membership> {
  const m = await getMembership();
  if (!m) redirect("/");
  return m;
}

export async function requireAdmin(): Promise<Membership> {
  const m = await requireMember();
  if (m.role !== "admin") throw new Error("Admins only");
  return m;
}

export function newInviteCode() {
  return randomBytes(9).toString("base64url");
}
