import "server-only";
import { headers } from "next/headers";

/** A full link to a page of the app: on APP_URL when it's set, else the address this request came to. */
export async function buildAppUrl(path: string) {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (base) return `${base}${path}`;
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000").split(",")[0].trim();
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() ?? "http";
  return `${proto}://${host}${path}`;
}

/** The group's invite link. */
export async function buildInviteUrl(code: string) {
  return buildAppUrl(`/join/${code}`);
}

/** A member's personal sign-in link (AUTH_MODE=invite). */
export async function buildSignInUrl(token: string) {
  return buildAppUrl(`/sign-in/${token}`);
}
