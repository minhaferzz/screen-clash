/**
 * Request identity, shared by Next.js pages/actions (src/lib/auth.ts) and the
 * Socket.IO server (src/server/socket.ts). No Next.js imports here on purpose.
 *
 *  - AUTH_MODE=cloudflare (production): Cloudflare Access sits in front of the app and
 *    sends a signed JWT in the `Cf-Access-Jwt-Assertion` header (and CF_Authorization
 *    cookie). We verify it against the team's public keys and trust the email inside.
 *  - AUTH_MODE=dev (local only): pick any email on /dev-login; stored in a plain cookie.
 */
import { createRemoteJWKSet, jwtVerify } from "jose";

export const DEV_COOKIE = "mn_dev_email";
export const CF_COOKIE = "CF_Authorization";
export const CF_HEADER = "cf-access-jwt-assertion";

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

async function verifyCloudflareJwt(token: string): Promise<string | null> {
  const team = process.env.CF_ACCESS_TEAM_DOMAIN; // e.g. myteam.cloudflareaccess.com
  const aud = process.env.CF_ACCESS_AUD;
  if (!team || !aud) throw new Error("CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD must be set");
  const issuer = `https://${team.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
  jwks ??= createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer, audience: aud });
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
}

/** Verified, normalized email for a request, or null. */
export async function emailFromRequest(req: {
  header: (name: string) => string | null | undefined;
  cookie: (name: string) => string | null | undefined;
}): Promise<string | null> {
  let email: string | null = null;
  if (authMode() === "cloudflare") {
    const token = req.header(CF_HEADER) ?? req.cookie(CF_COOKIE);
    if (token) email = await verifyCloudflareJwt(token);
  } else {
    email = req.cookie(DEV_COOKIE) ?? null;
  }
  return email?.trim().toLowerCase() || null;
}

/** Minimal Cookie header parser (for the Socket.IO handshake). */
export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of header?.split(";") ?? []) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    try {
      out[k] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[k] = part.slice(i + 1).trim();
    }
  }
  return out;
}
