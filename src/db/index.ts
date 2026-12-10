import "server-only";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { sharedClient, transactionScope } from "./client";
import * as schema from "./schema";

type Db = LibSQLDatabase<typeof schema>;

// Reuse one client across hot reloads in dev.
const globalForDb = globalThis as unknown as { db?: Db };

function create(): Db {
  const db = drizzle(sharedClient(), { schema, casing: "snake_case" });
  // Let the client tell a transaction's own call chain apart (see transactionScope).
  const transaction = db.transaction.bind(db);
  db.transaction = ((run, config) => transactionScope(() => transaction(run, config))) as Db["transaction"];
  return db;
}

function get(): Db {
  globalForDb.db ??= create();
  return globalForDb.db;
}

/**
 * The database. Opened on first use, so `next build` (which imports this) never creates
 * a database file.
 */
export const db = new Proxy({} as Db, {
  get: (_target, prop) => {
    const real = get();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export { schema };
