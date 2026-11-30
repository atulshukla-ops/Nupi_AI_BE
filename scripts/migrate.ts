/**
 * Applies db/migrations/*.sql in filename order, once each.
 * Usage: pnpm db:migrate   (reads DATABASE_URL from .env.local)
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";
import { loadEnv } from "./env";
import { dbConfig } from "../src/server/db-config";

loadEnv();
const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set"); process.exit(1); }

const dir = join(process.cwd(), "db", "migrations");
const client = new Client(dbConfig(url));

// TRUNCATE\b: the command, not a value such as the reply status 'truncated'.
const FORBIDDEN = /\b(DROP\s+(TABLE|SCHEMA|COLUMN|DATABASE)|TRUNCATE\b|DELETE\s+FROM|ALTER\s+TABLE\s+(?!nupi_ai\.))/i;

async function main() {
  await client.connect();
  // Strict mode: never block or run away on a shared server, and never leave the nupi_ai schema.
  await client.query(`SET lock_timeout = '5s'`);
  await client.query(`SET statement_timeout = '120s'`);
  await client.query(`CREATE SCHEMA IF NOT EXISTS nupi_ai`);
  await client.query(`CREATE TABLE IF NOT EXISTS nupi_ai.schema_migrations (filename varchar(200) PRIMARY KEY, applied_on timestamp NOT NULL DEFAULT now())`);
  const done = new Set((await client.query<{ filename: string }>(`SELECT filename FROM nupi_ai.schema_migrations`)).rows.map((r) => r.filename));
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (done.has(f)) { console.log(`skip  ${f}`); continue; }
    const sql = readFileSync(join(dir, f), "utf8");
    if (FORBIDDEN.test(sql)) { console.error(`REFUSED ${f}: destructive statement or a table outside nupi_ai`); process.exit(2); }
    if (/\bpublic\./i.test(sql)) { console.error(`REFUSED ${f}: references the public schema`); process.exit(2); }
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query(`INSERT INTO nupi_ai.schema_migrations (filename) VALUES ($1)`, [f]);
      await client.query("COMMIT");
      console.log(`apply ${f}`);
    } catch (e) {
      await client.query("ROLLBACK");
      console.error(`FAILED ${f}`);
      throw e;
    }
  }
  await client.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
