/**
 * End-to-end API tests against the real server and a real PostgreSQL.
 *   pnpm test:api
 *
 * What it does, start to finish:
 *   1. creates a throwaway database "<your database>_test" on the server
 *      DATABASE_URL points at (dropped and recreated on every run)
 *   2. runs the migrations and the seed (with demo people) into it
 *   3. builds the app (SKIP_BUILD=1 reuses the last build) and starts it on
 *      port 4100 in test mode: stand-in model, test sign-in, local file folder
 *   4. runs tests/api.test.ts against it and stops the server
 *
 * Your real database is only used to issue CREATE/DROP DATABASE for the
 * "_test" one. No Claude API key is needed and nothing is charged.
 */
import { spawn, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { loadEnv } from "./env";
import { dbConfig } from "../src/server/db-config";

loadEnv();
const PORT = process.env.TEST_API_PORT ?? "4100";
const base = process.env.DATABASE_URL;
if (!base) { console.error("DATABASE_URL is not set"); process.exit(1); }

const u = new URL(base);
const realName = decodeURIComponent(u.pathname.slice(1));
const testName = `${realName.replace(/_test$/, "")}_test`;
if (!/^[a-z0-9_]+$/i.test(testName)) { console.error(`Refusing to use database name "${testName}"`); process.exit(1); }
const testUrl = new URL(base); testUrl.pathname = `/${testName}`;
const filesDir = path.join(process.cwd(), ".data", "test-files");

const env: NodeJS.ProcessEnv = {
  ...process.env,
  DATABASE_URL: testUrl.toString(),
  NUPI_TEST_MODE: "1",
  FAKE_MODEL: "1",
  SEED_DEMO: "1",
  SEED_TEAM_BUDGETS: "default",
  NEXT_PUBLIC_ADMIN_EMAILS: "admin@nupipay.com",
  ALLOWED_ORIGINS: "http://localhost:3000",
  TRUSTED_PROXY_HOPS: "1",
  FILE_STORAGE_DIR: filesDir,
  S3_BUCKET: "",
  ANTHROPIC_API_KEY: "",
  API_URL: `http://localhost:${PORT}`,
};
const node = (args: string[], label: string) => {
  const r = spawnSync(process.execPath, args, { env, stdio: "inherit" });
  if (r.status !== 0) { console.error(`${label} failed`); process.exit(r.status ?? 1); }
};
const TSX = path.join("node_modules", "tsx", "dist", "cli.mjs");
const NEXT = path.join("node_modules", "next", "dist", "bin", "next");

async function main() {
  // 1. a fresh test database
  const admin = new Client(dbConfig(base!));
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${testName} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${testName}`);
  await admin.end();
  rmSync(filesDir, { recursive: true, force: true });
  console.log(`test database "${testName}" created`);

  // 2. schema and seed
  node([TSX, "scripts/migrate.ts"], "migrate");
  node([TSX, "scripts/seed.ts"], "seed");

  // 3. the real server, in test mode
  if (process.env.SKIP_BUILD !== "1") node([NEXT, "build"], "build");
  const server = spawn(process.execPath, [NEXT, "start", "-p", PORT], { env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  server.stdout.on("data", (d) => { log += d; });
  server.stderr.on("data", (d) => { log += d; });
  const stop = () => { if (!server.killed) server.kill(); };
  process.on("exit", stop);
  process.on("SIGINT", () => { stop(); process.exit(130); });

  let up = false;
  for (let i = 0; i < 60 && !up; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (server.exitCode !== null) break;
    up = await fetch(`${env.API_URL}/api/health`).then((r) => r.ok).catch(() => false);
  }
  if (!up) { console.error("the server did not start:\n" + log.slice(-2000)); stop(); process.exit(1); }

  // 4. the tests
  const t = spawnSync(process.execPath, [TSX, "--test", "tests/api.test.ts"], { env, stdio: "inherit" });
  stop();
  if (t.status !== 0) console.error("\n--- server output (last lines) ---\n" + log.split("\n").slice(-40).join("\n"));
  process.exit(t.status ?? 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
