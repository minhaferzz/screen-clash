import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Identity comes from one of two places:
 *  - AUTH_MODE=cloudflare (production): Cloudflare Access sits in front of the app and
 *    sends a signed JWT in the `Cf-Access-Jwt-Assertion` header. We verify it against the
 *    team's public keys and trust the email inside.
 *  - AUTH_MODE=dev (local only): pick any email on /dev-login; stored in a plain cookie.
 */
export const DEV_COOKIE = "mn_dev_email";

export type AuthMode = "cloudflare" | "dev";

export function authMode(): AuthMode {
  const mode = process.env.AUTH_MODE ?? "cloudflare";
  if (mode === "dev") {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_AUTH !== "true") {
      throw new Error(
        "AUTH_MODE=dev is refused in production. Use cloudflare, or set ALLOW_DEV_AUTH=true for local testing only.",
      );
    }
    return "dev";
  }
  if (mode !== "cloudflare") throw new Error(`Unknown AUTH_MODE: ${mode}`);
  return "cloudflare";
}

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

async function emailFromCloudflare(): Promise<string | null> {
  const team = process.env.CF_ACCESS_TEAM_DOMAIN; // e.g. myteam.cloudflareaccess.com
  const aud = process.env.CF_ACCESS_AUD;
  if (!team || !aud) throw new Error("CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD must be set");

  const h = await headers();
  const token =
    h.get("cf-access-jwt-assertion") ?? (await cookies()).get("CF_Authorization")?.value;
  if (!token) return null;

  const issuer = `https://${team.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  jwks ??= createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer, audience: aud });
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

async function emailFromDevCookie(): Promise<string | null> {
  return (await cookies()).get(DEV_COOKIE)?.value ?? null;
}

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
  const raw =
    authMode() === "cloudflare" ? await emailFromCloudflare() : await emailFromDevCookie();
  const email = raw?.trim().toLowerCase();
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
