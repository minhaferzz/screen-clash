import "server-only";
import { headers } from "next/headers";

/** The group's invite link: APP_URL when it's set, else the address this request came to. */
export async function buildInviteUrl(code: string) {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (base) return `${base}/join/${code}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}/join/${code}`;
}
