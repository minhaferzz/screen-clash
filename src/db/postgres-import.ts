/**
 * Moving a 1.x install from Postgres to SQLite. Runs once, on the first start of 2.x, when
 * DATABASE_URL still points at the old database and there is no SQLite file yet.
 *
 * Postgres data is only read, never changed, so going back to 1.x stays possible. (Its schema
 * is first brought up to date, exactly as starting the last 1.x release would.) The copy is
 * built in a side file and renamed into place only once every row is accounted for, so a
 * crash or a mismatch leaves no half-made database behind.
 */
import fs from "node:fs";
import path from "node:path";
import { createClient, type InStatement } from "@libsql/client";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { removeWithSidecars } from "./client";
import { runMigrations } from "./migrate";

/** Every table, parents before children so foreign keys hold at each step. */
const TABLES = [
  "users",
  "avatars",
  "groups",
  "group_members",
  "movies",
  "people",
  "movie_credits",
  "library_items",
  "cycles",
  "nominations",
  "spins",
  "matchups",
  "matchup_votes",
  "doors",
  "reviews",
  "attendance",
  "award_events",
  "award_categories",
  "award_nominees",
  "award_nominations",
  "ballots",
] as const;

/** Columns stored as JSON text in SQLite (jsonb or arrays in Postgres). */
const JSON_COLUMNS = new Set([
  "groups.surprise_excluded",
  "movies.genres",
  "movies.raw",
  "ballots.ranked_nominee_ids",
]);

const BATCH = 200;

/**
 * How to read each column out of Postgres. Times and days are converted in SQL, so the
 * result doesn't depend on how the driver happens to parse them: a time becomes
 * milliseconds since 1970, a day stays "YYYY-MM-DD".
 */
function selectExpression(column: string, dataType: string) {
  const c = `"${column}"`;
  if (dataType.startsWith("timestamp")) return `(extract(epoch from ${c}) * 1000)::bigint as ${c}`;
  if (dataType === "date") return `${c}::text as ${c}`;
  return c;
}

function toSqlite(table: string, column: string, dataType: string, value: unknown) {
  if (value === null || value === undefined) return null;
  if (JSON_COLUMNS.has(`${table}.${column}`)) return JSON.stringify(value);
  if (dataType.startsWith("timestamp") || typeof value === "bigint") return Number(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  return value as string | number | Buffer;
}

const log = (msg: string) => console.log(`[screen-clash] ${msg}`);

export async function importFromPostgres(databaseUrl: string, target: string): Promise<void> {
  const temp = `${target}.importing`;
  removeWithSidecars(temp);
  fs.mkdirSync(path.dirname(target), { recursive: true });

  log("moving your data from Postgres to SQLite (one time)…");
  const pg = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  const lite = createClient({ url: `file:${temp}` });
  try {
    // Bring every 1.x install to the same, final Postgres schema first.
    await migrate(drizzle(pg), { migrationsFolder: path.join(process.cwd(), "drizzle-pg") });
    await runMigrations(lite);

    const counts = new Map<string, number>();
    const statements: InStatement[] = [];
    for (const table of TABLES) {
      const columns = await pg<{ name: string; type: string }[]>`
        select column_name as name, data_type as type from information_schema.columns
        where table_schema = 'public' and table_name = ${table} order by ordinal_position`;
      const rows = await pg.unsafe(
        `select ${columns.map((c) => selectExpression(c.name, c.type)).join(", ")} from "${table}"`,
      );
      counts.set(table, rows.length);
      const insert = `insert into "${table}" (${columns.map((c) => `"${c.name}"`).join(", ")}) values (${columns.map(() => "?").join(", ")})`;
      for (const row of rows) {
        statements.push({ sql: insert, args: columns.map((c) => toSqlite(table, c.name, c.type, row[c.name])) });
      }
    }

    // One transaction: all of it or none of it.
    const tx = await lite.transaction("write");
    try {
      for (let i = 0; i < statements.length; i += BATCH) await tx.batch(statements.slice(i, i + BATCH));
      await tx.commit();
    } catch (e) {
      await tx.rollback();
      throw e;
    } finally {
      tx.close();
    }

    for (const table of TABLES) {
      const { rows } = await lite.execute(`select count(*) as n from "${table}"`);
      const got = Number(rows[0].n);
      if (got !== counts.get(table)) {
        throw new Error(`${table}: Postgres has ${counts.get(table)} rows, the copy has ${got}`);
      }
    }
    const broken = await lite.execute("pragma foreign_key_check");
    if (broken.rows.length) throw new Error(`${broken.rows.length} rows point at missing rows`);

    lite.close();
    removeWithSidecars(target); // a stale -wal next to the new file would be replayed into it
    fs.renameSync(temp, target);
    const total = [...counts.values()].reduce((a, b) => a + b, 0);
    log(`moved ${total} rows from Postgres. Your Postgres data was left as it was; once you're happy, remove the database container and DATABASE_URL.`);
  } catch (e) {
    lite.close();
    removeWithSidecars(temp);
    throw new Error(
      `Moving from Postgres failed, nothing was changed: ${e instanceof Error ? e.message : e}. ` +
        "To keep using the old version meanwhile, set the image tag back to the last 1.x release (1.1).",
      { cause: e },
    );
  } finally {
    await pg.end();
  }
}
