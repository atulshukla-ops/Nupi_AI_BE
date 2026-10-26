import "server-only";
import { Pool, type QueryResultRow } from "pg";
import { dbConfig } from "@/lib/db-config";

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

export async function q<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool().query<T>(text, params);
  return r.rows;
}
export async function one<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}
