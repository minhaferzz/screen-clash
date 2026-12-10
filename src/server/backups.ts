/**
 * Nightly backups, made by the app itself: a consistent copy of the database
 * (`VACUUM INTO`) in the data folder, checked, and pruned after BACKUP_KEEP_DAYS.
 *
 *   BACKUP_DIR        where they go (default: backups/ next to the database)
 *   BACKUP_KEEP_DAYS  how many days to keep (default 14 in production, 0 = off; off in dev)
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client";
import { databasePath, sharedClient } from "../db/client";

const PREFIX = "screen-clash-";
const SUFFIX = ".db";
const CHECK_EVERY_MS = 60 * 60 * 1000;

const log = (msg: string) => console.log(`[screen-clash] ${msg}`);

export function backupDir() {
  const fromEnv = process.env.BACKUP_DIR?.trim();
  return path.resolve(fromEnv || path.join(path.dirname(databasePath()), "backups"));
}

function keepDays() {
  const fallback = process.env.NODE_ENV === "production" ? 14 : 0;
  const fromEnv = process.env.BACKUP_KEEP_DAYS?.trim();
  const n = fromEnv ? Number(fromEnv) : fallback;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Local date, e.g. 2026-12-09: one backup per day. */
function today() {
  return new Date().toLocaleDateString("en-CA");
}

/** Make today's backup unless it exists. Returns its path, or null if there was nothing to do. */
export async function backupNow(dir = backupDir()): Promise<string | null> {
  const file = path.join(dir, `${PREFIX}${today()}${SUFFIX}`);
  if (fs.existsSync(file)) return null;
  fs.mkdirSync(dir, { recursive: true });
  const temp = `${file}.partial`;
  fs.rmSync(temp, { force: true });
  try {
    await sharedClient().execute({ sql: "vacuum into ?", args: [temp] });
    const copy = createClient({ url: `file:${temp}` });
    try {
      const { rows } = await copy.execute("pragma integrity_check");
      if (rows[0]?.integrity_check !== "ok") throw new Error(`integrity check: ${rows[0]?.integrity_check}`);
    } finally {
      copy.close();
    }
    fs.renameSync(temp, file);
    return file;
  } catch (e) {
    fs.rmSync(temp, { force: true });
    throw e;
  }
}

/** Delete backups older than `days` days. */
function prune(dir: string, days: number) {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const oldest = cutoff.toLocaleDateString("en-CA");
  for (const name of fs.readdirSync(dir)) {
    if (!name.startsWith(PREFIX) || !name.endsWith(SUFFIX)) continue;
    const day = name.slice(PREFIX.length, -SUFFIX.length);
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day < oldest) fs.rmSync(path.join(dir, name), { force: true });
  }
}

/** Back up now if today's is missing, then check again every hour. */
export function startBackups() {
  const days = keepDays();
  if (!days) return;
  const dir = backupDir();
  const tick = async () => {
    try {
      const made = await backupNow(dir);
      if (made) log(`backup saved: ${made}`);
      prune(dir, days);
    } catch (e) {
      console.error("[screen-clash] backup failed:", e);
    }
  };
  void tick();
  setInterval(tick, CHECK_EVERY_MS).unref();
}
