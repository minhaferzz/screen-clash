/**
 * Everything the database needs before the app takes requests: check the data folder is
 * really on the host, move a 1.x Postgres database over once, apply migrations.
 */
import fs from "node:fs";
import path from "node:path";
import { databasePath, removeWithSidecars, sharedClient } from "./client";
import { runMigrations } from "./migrate";
import { importFromPostgres } from "./postgres-import";

/** The folder the image expects to be mapped to the host. */
export const DATA_DIR = "/data";

/** Whether `dir` is its own mount (a Docker volume or bind mount), per /proc/self/mountinfo. */
function isMountPoint(dir: string): boolean {
  try {
    return fs
      .readFileSync("/proc/self/mountinfo", "utf8")
      .split("\n")
      .some((line) => line.split(" ")[4] === dir);
  } catch {
    return true; // not Linux: nothing to check
  }
}

/** Docker and Podman leave these in every container. Outside one, /data needn't be a mount. */
function inContainer(): boolean {
  return fs.existsSync("/.dockerenv") || fs.existsSync("/run/.containerenv");
}

export type DatabaseState = "ready" | "needs-data-volume";

export async function prepareDatabase(): Promise<DatabaseState> {
  const file = databasePath();

  // In the container, a database outside a mapped folder would vanish with the container.
  // Refuse to start on it, and touch nothing (an old Postgres database included).
  const inDataDir = path.dirname(file) === DATA_DIR || file.startsWith(`${DATA_DIR}/`);
  if (process.env.NODE_ENV === "production" && inDataDir && inContainer() && !isMountPoint(DATA_DIR)) {
    console.error(
      `[screen-clash] ${DATA_DIR} isn't mapped to a folder on the host, so nothing would be saved. ` +
        `Add a path: container ${DATA_DIR} → e.g. /mnt/user/appdata/screen-clash/data, then restart.`,
    );
    return "needs-data-volume";
  }

  // An empty file is no database (something opened the path before it was set up). With no
  // database file, leftover -wal/-shm files belong to a database that's gone: SQLite would
  // replay them into the new one.
  if (fs.existsSync(file) && fs.statSync(file).size === 0) fs.rmSync(file);
  if (!fs.existsSync(file)) removeWithSidecars(file);
  if (!fs.existsSync(file) && process.env.DATABASE_URL) {
    await importFromPostgres(process.env.DATABASE_URL, file);
  }

  const client = sharedClient();
  await client.execute("pragma journal_mode = wal");
  if (process.env.SKIP_MIGRATIONS !== "true") {
    await runMigrations(client);
    console.log("[screen-clash] database ready");
  }
  return "ready";
}
