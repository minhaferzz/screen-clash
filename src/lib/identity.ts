/**
 * Request identity, shared by Next.js pages/actions (src/lib/auth.ts) and the
 * Socket.IO server (src/server/socket.ts). No Next.js imports here on purpose.
 *
 *  - AUTH_MODE=cloudflare: Cloudflare Access sits in front of the app and sends a signed JWT
 *    in the `Cf-Access-Jwt-Assertion` header (and CF_Authorization cookie). We verify it
 *    against the team's public keys and trust the email inside.
 *  - AUTH_MODE=header: some other sign-in proxy (Authelia, Authentik, oauth2-proxy,
 *    Tailscale Serve…) sits in front and puts the user's email or username in the header
 *    named by AUTH_HEADER. Only believed from AUTH_TRUSTED_PROXIES (default: this machine
 *    and private networks); from anywhere else the header is dropped.
 *  - AUTH_MODE=invite: no proxy. The group's invite link is the way in: you pick a name and
 *    get a session cookie signed with AUTH_SECRET (or a key the app makes and keeps in the
 *    database). A personal sign-in link (Settings) signs
 *    you in on another device.
 *  - AUTH_MODE=dev (local only): pick any email on /dev-login; stored in a plain cookie.
 */
import { randomBytes } from "node:crypto";
import { BlockList, isIP } from "node:net";
import { createRemoteJWKSet, jwtVerify, SignJWT } from "jose";
import { sharedClient } from "../db/client";

export const DEV_COOKIE = "mn_dev_email";
export const CF_COOKIE = "CF_Authorization";
export const CF_HEADER = "cf-access-jwt-assertion";
export const SESSION_COOKIE = "sc_session";
/** As long as browsers keep a cookie (400 days). The personal sign-in link gets you back after. */
export const SESSION_MAX_AGE = 400 * 24 * 60 * 60;

export const AUTH_MODES = ["cloudflare", "header", "invite", "dev"] as const;
export type AuthMode = (typeof AUTH_MODES)[number];

export function authMode(): AuthMode {
  const mode = process.env.AUTH_MODE ?? "cloudflare";
  if (mode === "dev") {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEV_AUTH !== "true") {
      throw new Error(
        "AUTH_MODE=dev is refused in production. Use cloudflare, header or invite, or set ALLOW_DEV_AUTH=true for local testing only.",
      );
    }
    return "dev";
  }
  if (!(AUTH_MODES as readonly string[]).includes(mode)) {
    throw new Error(`Unknown AUTH_MODE: ${mode} (use ${AUTH_MODES.join(", ")})`);
  }
  return mode as AuthMode;
}

// ── cloudflare ─────────────────────────────────────────────────────────────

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

// ── header ─────────────────────────────────────────────────────────────────

function identityHeader(): string {
  const name = process.env.AUTH_HEADER?.trim().toLowerCase();
  if (!name) {
    throw new Error(
      "AUTH_MODE=header needs AUTH_HEADER: the header your proxy puts the user's email in (e.g. Remote-Email, X-Forwarded-Email)",
    );
  }
  return name;
}

/**
 * Where the identity header may come from: AUTH_TRUSTED_PROXIES, a comma-separated list of
 * addresses and ranges (CIDR). Unset, it's this machine and private networks (which covers
 * a proxy in another Docker container), so a port forwarded to the internet by mistake
 * can't be used to sign in as anyone.
 */
const DEFAULT_TRUSTED_PROXIES = [
  "127.0.0.0/8",
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "::1/128",
  "fc00::/7",
];

let trusted: { list: BlockList; entries: string[] } | undefined;

function normalizeIp(address: string): string {
  // Node reports IPv4 clients on a dual-stack socket as "::ffff:1.2.3.4".
  return address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1] ?? address;
}

function trustedProxies(): { list: BlockList; entries: string[] } {
  if (trusted) return trusted;
  const fromEnv = process.env.AUTH_TRUSTED_PROXIES?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const entries = fromEnv?.length ? fromEnv : DEFAULT_TRUSTED_PROXIES;
  const list = new BlockList();
  for (const entry of entries) {
    const [rawAddress, bits, ...rest] = entry.split("/");
    const address = bits === undefined ? normalizeIp(rawAddress) : rawAddress;
    const type = isIP(address) === 6 ? "ipv6" : isIP(address) === 4 ? "ipv4" : null;
    const prefix = bits === undefined ? null : /^\d+$/.test(bits) ? Number(bits) : NaN;
    const max = type === "ipv6" ? 128 : 32;
    if (!type || rest.length || (prefix !== null && !(Number.isInteger(prefix) && prefix >= 0 && prefix <= max))) {
      throw new Error(
        `AUTH_TRUSTED_PROXIES: "${entry}" isn't an address or range (e.g. 172.18.0.2 or 172.18.0.0/16)`,
      );
    }
    if (prefix === null) list.addAddress(address, type);
    else list.addSubnet(address, prefix, type);
  }
  trusted = { list, entries };
  return trusted;
}

/** AUTH_MODE=header's settings, checked: throws if AUTH_HEADER or AUTH_TRUSTED_PROXIES is wrong. */
export function headerModeConfig(): { header: string; proxies: string[] } {
  return { header: identityHeader(), proxies: trustedProxies().entries };
}

/** Whether a request from this address may carry the identity header (AUTH_MODE=header). */
export function isTrustedProxy(address: string | undefined): boolean {
  if (!address) return false;
  const ip = normalizeIp(address);
  const type = isIP(ip) === 6 ? "ipv6" : isIP(ip) === 4 ? "ipv4" : null;
  return !!type && trustedProxies().list.check(ip, type);
}

/**
 * AUTH_MODE=header: drop the identity header from a request that didn't come from a
 * trusted proxy, before anything reads it. Returns true if it dropped one. (server.ts
 * calls this on every request; Socket.IO checks the address itself.)
 */
export function stripUntrustedIdentity(req: {
  headers: Record<string, string | string[] | undefined>;
  socket: { remoteAddress?: string };
}): boolean {
  if (authMode() !== "header") return false;
  const name = identityHeader();
  if (req.headers[name] === undefined || isTrustedProxy(req.socket.remoteAddress)) return false;
  delete req.headers[name];
  warnUntrusted(req.socket.remoteAddress);
  return true;
}

const warned = new Set<string>();

function warnUntrusted(address: string | undefined) {
  const key = address ? normalizeIp(address) : "unknown";
  if (warned.has(key) || warned.size > 100) return;
  warned.add(key);
  console.warn(
    `[screen-clash] Ignored the ${process.env.AUTH_HEADER?.trim() ?? identityHeader()} header from ${key}: not in AUTH_TRUSTED_PROXIES (${trustedProxies().entries.join(", ")}). ` +
      "If that's your sign-in proxy, add its address there.",
  );
}

// ── invite ─────────────────────────────────────────────────────────────────

let sessionKey: Promise<Uint8Array> | undefined;

/**
 * The key sessions are signed with: AUTH_SECRET, or else one made on first use and kept in
 * the database (so it survives restarts, and a restored backup still has it).
 */
function getSessionKey(): Promise<Uint8Array> {
  sessionKey ??= loadSessionKey().catch((err) => {
    sessionKey = undefined; // try again next time
    throw err;
  });
  return sessionKey;
}

/** Throws if AUTH_SECRET is set but too short. */
export function validateAuthSecret(): string | undefined {
  const secret = process.env.AUTH_SECRET?.trim();
  if (secret && secret.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
  return secret || undefined;
}

async function loadSessionKey(): Promise<Uint8Array> {
  let secret = validateAuthSecret();
  if (!secret) {
    const client = sharedClient();
    // "insert or ignore" then read: two first requests at once end up with the same key.
    await client.execute({
      sql: "insert or ignore into app_secrets (key, value) values ('session-key', ?)",
      args: [randomBytes(32).toString("base64url")],
    });
    const { rows } = await client.execute(
      "select value from app_secrets where key = 'session-key'",
    );
    secret = String(rows[0].value);
  }
  return new TextEncoder().encode(secret);
}

/** A signed session for one user, valid until they're signed out everywhere. */
export async function signSession(user: { id: number; sessionVersion: number }): Promise<string> {
  return new SignJWT({ v: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(await getSessionKey());
}

async function emailFromSession(token: string): Promise<string | null> {
  const key = await getSessionKey();
  let id: number, version: unknown;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    id = Number(payload.sub);
    version = payload.v;
  } catch {
    return null;
  }
  if (!Number.isInteger(id)) return null;
  // Checked against the database each time, so signing out everywhere (or being removed from
  // the group) takes effect at once.
  const { rows } = await sharedClient().execute({
    sql: "select email, session_version from users where id = ? limit 1",
    args: [id],
  });
  const row = rows[0];
  if (!row || Number(row.session_version) !== version) return null;
  return String(row.email);
}

/** Invite-mode users have no real email; this stands in for one in the users table. */
export function placeholderEmail(): string {
  return `invite-${randomBytes(9).toString("base64url").toLowerCase()}@screen-clash.invalid`;
}

// ── any mode ───────────────────────────────────────────────────────────────

/** Verified, normalized email (or proxy username) for a request, or null. */
export async function emailFromRequest(req: {
  header: (name: string) => string | null | undefined;
  cookie: (name: string) => string | null | undefined;
  /**
   * Who sent the request, for AUTH_MODE=header. Leave out only where untrusted identity
   * headers were already dropped (Next.js requests: see stripUntrustedIdentity).
   */
  remoteAddress?: string;
}): Promise<string | null> {
  let email: string | null = null;
  switch (authMode()) {
    case "cloudflare": {
      const token = req.header(CF_HEADER) ?? req.cookie(CF_COOKIE);
      if (token) email = await verifyCloudflareJwt(token);
      break;
    }
    case "header": {
      const raw = req.header(identityHeader());
      if ("remoteAddress" in req && !isTrustedProxy(req.remoteAddress)) {
        if (raw !== undefined && raw !== null) warnUntrusted(req.remoteAddress);
        break;
      }
      // A proxy may send a list ("a@x.com, b@y.com") when chained; the first is the user.
      email = raw?.split(",")[0] ?? null;
      break;
    }
    case "invite": {
      const token = req.cookie(SESSION_COOKIE);
      if (token) email = await emailFromSession(token);
      break;
    }
    case "dev":
      email = req.cookie(DEV_COOKIE) ?? null;
      break;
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
