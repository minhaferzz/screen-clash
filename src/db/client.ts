import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
import { createClient, type Client, type InStatement, type Transaction, type TransactionMode } from "@libsql/client";

/** Where the database file lives: DATABASE_PATH, else /data in production, ./data in dev. */
export function databasePath(): string {
  const fromEnv = process.env.DATABASE_PATH?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return process.env.NODE_ENV === "production"
    ? "/data/screen-clash.db"
    : path.resolve("data", "screen-clash.db");
}

/** Delete a database file with its -wal, -shm and -journal files. */
export function removeWithSidecars(file: string) {
  for (const f of [file, `${file}-wal`, `${file}-shm`, `${file}-journal`]) fs.rmSync(f, { force: true });
}

/**
 * One writer at a time, in this process.
 *
 * SQLite allows a single writer. The app is one Node process, so a second writer can't
 * simply wait for the lock: SQLite's busy wait would block the event loop that the first
 * writer needs to finish. Instead every write (a transaction, or a single statement outside
 * one) queues here, and reads never wait (WAL mode). This also stands in for the
 * `SELECT … FOR UPDATE` row locks the Postgres version used: a transaction sees no other
 * writes until it commits.
 */
class WriteLock {
  #tail: Promise<void> = Promise.resolve();

  async acquire(): Promise<() => void> {
    let release!: () => void;
    const next = new Promise<void>((resolve) => (release = resolve));
    const previous = this.#tail;
    this.#tail = previous.then(() => next);
    await previous;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      release();
    };
  }
}

/**
 * Marks a db.transaction() call chain (see transactionScope), and whether its transaction
 * holds the write lock yet. A write through `db` from inside it would wait forever for the
 * lock its own transaction holds, so that throws instead.
 */
// On globalThis like the client (see sharedClient): server.ts and Next's bundle each load this
// module, and the scope a transaction is opened in must be the one the client checks.
const scopeStore = globalThis as unknown as { screenClashTxScope?: AsyncLocalStorage<{ holds: boolean }> };
const scope = (scopeStore.screenClashTxScope ??= new AsyncLocalStorage<{ holds: boolean }>());

/** Run a db.transaction() call inside a scope the client can see (see `scope`). */
export function transactionScope<T>(run: () => T): T {
  return scope.run({ holds: false }, run);
}

const READ_ONLY = /^\s*(select|explain)\b/i;

function statementSql(stmt: InStatement | [string, unknown?] | string): string {
  if (typeof stmt === "string") return stmt;
  if (Array.isArray(stmt)) return stmt[0];
  return stmt.sql;
}

/**
 * Wrap a libsql client so writes go through one WriteLock (see above). Everything else is
 * passed straight through.
 */
function serialize(client: Client): Client {
  const lock = new WriteLock();

  const guard = () => {
    if (scope.getStore()?.holds) {
      throw new Error(
        "Database write outside the open transaction: inside db.transaction(), write through tx, not db.",
      );
    }
  };

  const locked = async <T>(run: () => Promise<T>): Promise<T> => {
    guard();
    const release = await lock.acquire();
    try {
      return await run();
    } finally {
      release();
    }
  };

  const wrapTransaction = (tx: Transaction, release: () => void): Transaction =>
    new Proxy(tx, {
      get(target, prop, receiver) {
        if (prop === "commit" || prop === "rollback") {
          return async () => {
            try {
              await target[prop]();
            } finally {
              release();
            }
          };
        }
        if (prop === "close") {
          return () => {
            try {
              target.close();
            } finally {
              release();
            }
          };
        }
        const value = Reflect.get(target, prop, receiver);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });

  return new Proxy(client, {
    get(target, prop, receiver) {
      switch (prop) {
        case "execute":
          return (stmt: InStatement | string, args?: never) => {
            const run = () => (args === undefined ? target.execute(stmt as InStatement) : target.execute(stmt as string, args));
            return READ_ONLY.test(statementSql(stmt)) ? run() : locked(run);
          };
        case "batch":
          return (stmts: Parameters<Client["batch"]>[0], mode?: Parameters<Client["batch"]>[1]) =>
            stmts.every((s) => READ_ONLY.test(statementSql(s as InStatement)))
              ? target.batch(stmts, mode)
              : locked(() => target.batch(stmts, mode));
        case "migrate":
          return (stmts: InStatement[]) => locked(() => target.migrate(stmts));
        case "executeMultiple":
          return (sql: string) => locked(() => target.executeMultiple(sql));
        case "transaction":
          return async (mode: TransactionMode = "write") => {
            guard();
            const release = await lock.acquire();
            const current = scope.getStore();
            try {
              const tx = await target.transaction(mode);
              if (current) current.holds = true;
              return wrapTransaction(tx, () => {
                if (current) current.holds = false;
                release();
              });
            } catch (e) {
              release();
              throw e;
            }
          };
        default: {
          const value = Reflect.get(target, prop, receiver);
          return typeof value === "function" ? value.bind(target) : value;
        }
      }
    },
  });
}

/**
 * Open the database file, creating its folder. libsql turns foreign keys on for every
 * connection; WAL mode is stored in the file itself (set by prepareDatabase).
 */
export function openClient(file = databasePath()): Client {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // `timeout` only matters for another process (a backup copy, a script) holding the lock.
  const client = createClient({ url: `file:${file}`, timeout: 5000, concurrency: 8 });
  return serialize(client);
}

/**
 * The process's one client. The custom server (server.ts) and Next's server code are
 * bundled separately, so this lives on globalThis: both must share one WriteLock.
 */
export function sharedClient(): Client {
  const store = globalThis as unknown as { screenClashDb?: Client };
  store.screenClashDb ??= openClient();
  return store.screenClashDb;
}
