import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { Pool, type PoolClient, type QueryResultRow } from "pg";
import { dbConfig } from "@/server/db-config";

declare global {
  var __nupiPool: Pool | undefined;
}

/** Shared pool (survives Next dev hot reloads). Everything lives in schema nupi_ai. */
export function pool(): Pool {
  if (!global.__nupiPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set in .env.local");
    global.__nupiPool = new Pool({
      ...dbConfig(url),
      max: 10,
      options: "-c search_path=nupi_ai -c lock_timeout=5s -c statement_timeout=60s",
    });
  }
  return global.__nupiPool;
}

/** The connection of the transaction this call is running inside, if any. */
const txStore = new AsyncLocalStorage<PoolClient>();

/** Runs on the surrounding transaction's connection when there is one, otherwise on the pool. */
export async function q<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await (txStore.getStore() ?? pool()).query<T>(text, params);
  return r.rows;
}
export async function one<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

/**
 * All-or-nothing writes. Every `q` / `one` call made inside `fn` (including
 * calls made by functions it awaits) runs in one transaction: it commits when
 * `fn` resolves and rolls back when it throws. Nested calls join the outer
 * transaction. Do not start work inside `fn` that is not awaited.
 */
export async function withTransaction<T>(fn: () => Promise<T>): Promise<T> {
  if (txStore.getStore()) return fn();
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await txStore.run(client, fn);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
