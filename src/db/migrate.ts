import path from "node:path";
import type { Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

/** Applies pending SQL migrations from ./drizzle. Safe to run on every startup. */
export async function runMigrations(client: Client) {
  await migrate(drizzle(client), {
    migrationsFolder: path.join(process.cwd(), "drizzle"),
  });
}
