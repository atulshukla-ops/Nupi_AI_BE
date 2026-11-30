/**
 * Background worker: a second process beside the web server, for work that
 * must not depend on a browser request being alive.
 *
 *   pnpm worker
 *
 * Today it has one job: once a minute, close budget reservations whose request
 * died (the server stopped mid-reply), so held money is charged or released and
 * the reply is marked interrupted. The chat route also does this for the
 * sender on every send, so budgets stay right even while the worker is down;
 * the worker covers people who have not sent anything since.
 *
 * Safe to run more than one copy: each reservation is closed by a single UPDATE.
 */
import { loadEnv } from "../scripts/env";
import { reapExpired } from "@/server/billing/reserve";
import { pool } from "@/server/db";

// The web server gets .env.local from Next.js; this process reads it itself.
loadEnv();

const EVERY_MS = 60_000;
let stopping = false;

async function tick() {
  try {
    const n = await reapExpired();
    if (n) console.log(`${new Date().toISOString()} closed ${n} expired reservation(s)`);
  } catch (e) {
    // Keep running: the database may be restarting.
    console.error(`${new Date().toISOString()} reaper failed:`, e instanceof Error ? e.message : e);
  }
}

async function main() {
  console.log(`${new Date().toISOString()} worker started`);
  await tick();
  const timer = setInterval(() => { if (!stopping) void tick(); }, EVERY_MS);
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    await pool().end().catch(() => {});
    console.log(`${new Date().toISOString()} worker stopped`);
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

void main();
