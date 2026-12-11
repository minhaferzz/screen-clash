import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  authMode,
  emailFromRequest,
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  signSession,
} from "./identity";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export { authMode, DEV_COOKIE, placeholderEmail } from "./identity";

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
  const mode = authMode();
  if (mode === "dev") redirect("/dev-login");
  if (mode === "invite") redirect("/welcome");
  // Behind the sign-in proxy this should never happen: it blocks unauthenticated requests.
  throw new Error(
    mode === "header"
      ? `No ${process.env.AUTH_HEADER?.trim()} header on this request: is the sign-in proxy in front of the app, and its address in AUTH_TRUSTED_PROXIES? (The server log names any address it ignored.)`
      : "No Cloudflare Access identity on this request",
  );
}

/**
 * AUTH_MODE=invite: sign this browser in as the user. Only from a server action (cookies
 * can't be set while a page renders).
 */
export async function startSession(userId: number) {
  const user = await db.query.users.findFirst({ where: eq(schema.users.id, userId) });
  if (!user) throw new Error("No such user");
  const h = await headers();
  // Secure only when this request came over https (a TLS proxy says so): browsers drop
  // secure cookies on plain http, which a LAN install may well be.
  const https = h.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase() === "https";
  (await cookies()).set(SESSION_COOKIE, await signSession(user), {
    httpOnly: true,
    sameSite: "lax",
    secure: https,
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

function pick(u: typeof schema.users.$inferSelect): CurrentUser {
  return { id: u.id, email: u.email, name: u.name, avatarUrl: u.avatarUrl };
}

function defaultName(email: string) {
  const local = email.split("@")[0].replace(/[._-]+/g, " ");
  return local.replace(/\b\w/g, (c) => c.toUpperCase());
}
