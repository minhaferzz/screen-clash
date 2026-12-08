import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { authMode, emailFromRequest } from "./identity";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export { authMode, DEV_COOKIE } from "./identity";

export type CurrentUser = {
  id: number;
  email: string;
  name: string;
  avatarUrl: string | null;
};

/** The signed-in user (created on first visit), or null if there's no verified identity. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Per-request by nature: opt out of build-time prerendering before touching config.
  await connection();
  const [h, c] = await Promise.all([headers(), cookies()]);
  const email = await emailFromRequest({
    header: (n) => h.get(n),
    cookie: (n) => c.get(n)?.value,
  });
  if (!email) return null;

  const existing = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (existing) return pick(existing);

  const [created] = await db
    .insert(schema.users)
    .values({ email, name: defaultName(email) })
    .onConflictDoUpdate({ target: schema.users.email, set: { email } })
    .returning();
  return pick(created);
});

/** Like getCurrentUser, but sends anonymous visitors to the right place. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (user) return user;
  if (authMode() === "dev") redirect("/dev-login");
  // Behind Cloudflare Access this should never happen; the tunnel blocks unauthenticated requests.
  throw new Error("No Cloudflare Access identity on this request");
}

function pick(u: typeof schema.users.$inferSelect): CurrentUser {
  return { id: u.id, email: u.email, name: u.name, avatarUrl: u.avatarUrl };
}

function defaultName(email: string) {
  const local = email.split("@")[0].replace(/[._-]+/g, " ");
  return local.replace(/\b\w/g, (c) => c.toUpperCase());
}
