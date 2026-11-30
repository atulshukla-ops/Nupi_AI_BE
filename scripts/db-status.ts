/**
 * Read-only: can we reach the database, and what state is the nupi_ai schema in?
 * Usage: pnpm db:status
 */
import { Client } from "pg";
import { loadEnv } from "./env";
import { dbConfig } from "../src/server/db-config";

loadEnv();
const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set"); process.exit(1); }

async function main() {
  const c = new Client(dbConfig(url!));
  await c.connect();
  const one = async <T>(sql: string) => (await c.query(sql)).rows as T[];
  const [{ db, usr, version, tz }] = await one<{ db: string; usr: string; version: string; tz: string }>(`SELECT current_database() AS db, current_user AS usr, split_part(version(), ' ', 2) AS version, current_setting('TimeZone') AS tz`);
  console.log(`connected: database=${db} user=${usr} postgres=${version} timezone=${tz}`);
  const [{ can }] = await one<{ can: boolean }>(`SELECT has_database_privilege(current_user, current_database(), 'CREATE') AS can`);
  console.log(`may create schemas: ${can}`);
  const schemas = await one<{ nspname: string }>(`SELECT nspname FROM pg_namespace WHERE nspname NOT LIKE 'pg_%' AND nspname <> 'information_schema' ORDER BY 1`);
  console.log(`schemas: ${schemas.map((s) => s.nspname).join(", ")}`);
  if (!schemas.some((s) => s.nspname === "nupi_ai")) { console.log("nupi_ai: not created yet (run pnpm db:migrate)"); await c.end(); return; }
  const tables = await one<{ table_name: string }>(`SELECT table_name FROM information_schema.tables WHERE table_schema='nupi_ai' ORDER BY 1`);
  console.log(`nupi_ai tables (${tables.length}): ${tables.map((t) => t.table_name).join(", ")}`);
  if (tables.some((t) => t.table_name === "schema_migrations")) {
    const done = await one<{ filename: string }>(`SELECT filename FROM nupi_ai.schema_migrations ORDER BY 1`);
    console.log(`migrations applied: ${done.map((d) => d.filename).join(", ") || "none"}`);
  }
  if (tables.some((t) => t.table_name === "users_master")) {
    const [{ users, models, teams }] = await one<{ users: string; models: string; teams: string }>(`SELECT (SELECT count(*) FROM nupi_ai.users_master WHERE is_deleted=false) AS users, (SELECT count(*) FROM nupi_ai.ai_model_master WHERE is_deleted=false) AS models, (SELECT count(*) FROM information_schema.tables WHERE table_schema='nupi_ai' AND table_name='user_type_master') AS teams`);
    console.log(`rows: users=${users} models=${models} teams_table=${teams === "1" ? "yes" : "no"}`);
  }
  await c.end();
}
main().catch((e) => { console.error("could not read the database:", e instanceof Error ? e.message : e); process.exit(1); });
