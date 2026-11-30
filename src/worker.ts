/**
 * Background worker: a second process beside the web server, for work that
 * must not depend on a browser request being alive.
 *
 *   pnpm worker
 *
 * Jobs:
 *  - every minute: close budget reservations whose request died (the server stopped mid-reply), so held money is charged or released and
 * the reply is marked interrupted. The chat route also does this for the
 * sender on every send, so budgets stay right even while the worker is down;
 * the worker covers people who have not sent anything since.
 *
 *  - every minute: read chats that have been quiet for MEMORY_IDLE_MINUTES (default 10)
 *    for facts worth remembering (src/server/memory)
 *  - every hour: expire memories nobody confirmed for 180 days and purge deleted ones
 *
 * Safe to run more than one copy: a reservation is closed by a single UPDATE and a
 * chat is claimed before it is read.
 */
import { loadEnv } from "../scripts/env";
import { reapExpired } from "@/server/billing/reserve";
import { extractPending } from "@/server/memory/extract";
import { cleanupMemories } from "@/server/memory/store";
import { pool } from "@/server/db";

// The web server gets .env.local from Next.js; this process reads it itself.
loadEnv();

const EVERY_MS = 60_000;
const IDLE_MINUTES = Math.max(1, Number(process.env.MEMORY_IDLE_MINUTES) || 10);
let lastCleanup = 0;
let stopping = false;

async function tick() {
  try {
    const n = await reapExpired();
    if (n) console.log(`${new Date().toISOString()} closed ${n} expired reservation(s)`);
  } catch (e) {
    // Keep running: the database may be restarting.
    console.error(`${new Date().toISOString()} reaper failed:`, e instanceof Error ? e.message : e);
  }
  try {
    const r = await extractPending({ idleMinutes: IDLE_MINUTES, limit: 5 });
    if (r.chats || r.failed) console.log(`${new Date().toISOString()} memory: read ${r.chats} chat(s), added ${r.added}, updated ${r.updated}, rejected ${r.rejected}, failed ${r.failed}`);
    if (Date.now() - lastCleanup > 60 * 60_000) {
      lastCleanup = Date.now();
      const c = await cleanupMemories();
      if (c.expired || c.purged) console.log(`${new Date().toISOString()} memory cleanup: expired ${c.expired}, purged ${c.purged}`);
    }
  } catch (e) {
    console.error(`${new Date().toISOString()} memory job failed:`, e instanceof Error ? e.message : e);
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
