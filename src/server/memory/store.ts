import "server-only";
/**
 * Stored memories. Every query filters on the owner: a memory is only ever
 * read for, shown to, or changed by the person it is about.
 */
import { HttpError } from "../errors";
import { q, one, withTransaction } from "../db";
import { CATEGORIES, MAX_ACTIVE, MAX_CONTENT_CHARS, overCap, renderSnapshot, type Category, type Memory, type Verdict } from "./rules";

export interface MemoryInfo extends Memory { source: "extracted" | "user"; sourceChatId: string | null; createdAt: string }

interface Row { user_memory_id: string; category: Category; content: string; is_pinned: boolean; source: "extracted" | "user"; source_chat_id: string | null; last_confirmed_on: Date; created_on: Date }
const COLS = `user_memory_id, category, content, is_pinned, source, source_chat_id, last_confirmed_on, created_on`;
const toInfo = (r: Row): MemoryInfo => ({ id: r.user_memory_id, category: r.category, content: r.content, pinned: r.is_pinned, source: r.source, sourceChatId: r.source_chat_id, lastConfirmedOn: r.last_confirmed_on.toISOString(), createdAt: r.created_on.toISOString() });

/** The person's current memories, in the order they are used. */
export async function listMemories(userId: string): Promise<MemoryInfo[]> {
  const rows = await q<Row>(`SELECT ${COLS} FROM user_memory WHERE users_master_id=$1::bigint AND status='active' AND is_deleted=false ORDER BY is_pinned DESC, last_confirmed_on DESC, user_memory_id`, [userId]);
  return rows.map(toInfo);
}

/** The memory text a new chat starts with. Empty when the person has switched memory off. */
export async function memorySnapshot(userId: string): Promise<string> {
  const on = await one<{ memory_enabled: boolean }>(`SELECT memory_enabled FROM users_master WHERE users_master_id=$1::bigint`, [userId]);
  if (!on?.memory_enabled) return "";
  return renderSnapshot(await listMemories(userId));
}

const clean = (content: string) => {
  const c = content.replace(/\s+/g, " ").trim();
  if (!c) throw new HttpError(400, "A memory cannot be empty");
  if (c.length > MAX_CONTENT_CHARS) throw new HttpError(400, `A memory can be at most ${MAX_CONTENT_CHARS} characters`);
  return c;
};
const insert = (userId: string, a: { category: Category; content: string; source: "extracted" | "user"; pinned?: boolean; chatId?: string | null; messageId?: string | null; quote?: string | null; supersedes?: string | null }) =>
  one<Row>(`INSERT INTO user_memory (users_master_id, category, content, is_pinned, source, source_chat_id, source_message_id, evidence_quote, supersedes_id, created_by, created_on)
            VALUES ($1::bigint,$2,$3,$4,$5,$6::bigint,$7::bigint,$8,$9::bigint,$1::bigint,now()) RETURNING ${COLS}`,
    [userId, a.category, a.content, a.pinned ?? false, a.source, a.chatId ?? null, a.messageId ?? null, a.quote ?? null, a.supersedes ?? null]);

/** Expires the lowest-ranked unpinned memories once the person is over the cap. */
async function enforceCap(userId: string) {
  const ids = overCap(await listMemories(userId), MAX_ACTIVE);
  if (ids.length) await q(`UPDATE user_memory SET status='expired', modified_by=$1::bigint, modified_on=now() WHERE users_master_id=$1::bigint AND user_memory_id = ANY($2::bigint[])`, [userId, ids]);
}

/** A memory the person typed themselves in Settings. */
export async function addMemory(userId: string, a: { category: string; content: string; pinned?: boolean }): Promise<MemoryInfo> {
  if (!(CATEGORIES as readonly string[]).includes(a.category)) throw new HttpError(400, "Unknown category");
  return withTransaction(async () => {
    const r = await insert(userId, { category: a.category as Category, content: clean(a.content), source: "user", pinned: a.pinned });
    await enforceCap(userId);
    return toInfo(r!);
  });
}

/**
 * Changes one of the person's memories. Pinning changes the row in place. New
 * wording creates a new version and keeps the old one as history.
 */
export async function editMemory(userId: string, id: string, a: { content?: string; category?: string; pinned?: boolean }): Promise<MemoryInfo> {
  return withTransaction(async () => {
    const cur = await one<Row>(`SELECT ${COLS} FROM user_memory WHERE user_memory_id=$1::bigint AND users_master_id=$2::bigint AND status='active' AND is_deleted=false FOR UPDATE`, [id, userId]);
    if (!cur) throw new HttpError(404, "Memory not found");
    if (a.category !== undefined && !(CATEGORIES as readonly string[]).includes(a.category)) throw new HttpError(400, "Unknown category");
    const content = a.content !== undefined ? clean(a.content) : cur.content;
    const category = (a.category ?? cur.category) as Category;
    const pinned = a.pinned ?? cur.is_pinned;
    if (content === cur.content && category === cur.category) {
      const r = await one<Row>(`UPDATE user_memory SET is_pinned=$3, modified_by=$2::bigint, modified_on=now() WHERE user_memory_id=$1::bigint RETURNING ${COLS}`, [id, userId, pinned]);
      return toInfo(r!);
    }
    await q(`UPDATE user_memory SET status='superseded', modified_by=$2::bigint, modified_on=now() WHERE user_memory_id=$1::bigint`, [id, userId]);
    // Once the person has worded it themselves, it is theirs: the source becomes "user".
    const r = await insert(userId, { category, content, source: "user", pinned, chatId: cur.source_chat_id, supersedes: id });
    return toInfo(r!);
  });
}

/** Removes a memory from use at once. The row is purged for good 30 days later (see cleanup). */
export async function removeMemory(userId: string, id: string) {
  const r = await q(`UPDATE user_memory SET status='deleted', is_deleted=true, modified_by=$2::bigint, modified_on=now() WHERE user_memory_id=$1::bigint AND users_master_id=$2::bigint AND is_deleted=false RETURNING user_memory_id`, [id, userId]);
  if (!r.length) throw new HttpError(404, "Memory not found");
}

/** Removes every memory the person has. */
export async function removeAllMemories(userId: string): Promise<number> {
  const r = await q(`UPDATE user_memory SET status='deleted', is_deleted=true, modified_by=$1::bigint, modified_on=now() WHERE users_master_id=$1::bigint AND is_deleted=false RETURNING user_memory_id`, [userId]);
  return r.length;
}

/** Writes what an extraction decided. Call inside the extraction's transaction. */
export async function applyVerdict(userId: string, chatId: string, messageId: string, v: Verdict): Promise<{ added: number; updated: number }> {
  let added = 0, updated = 0;
  if (v.confirmed.length) await q(`UPDATE user_memory SET last_confirmed_on=now() WHERE users_master_id=$1::bigint AND user_memory_id = ANY($2::bigint[]) AND status='active'`, [userId, v.confirmed]);
  for (const a of v.accepted) {
    if (a.op === "add") { await insert(userId, { category: a.category, content: a.content, source: "extracted", chatId, messageId, quote: a.quote }); added++; continue; }
    // A corrected fact: the old row becomes history, the new one takes its place and keeps its pin.
    const old = await one<{ is_pinned: boolean }>(`UPDATE user_memory SET status='superseded', modified_by=$2::bigint, modified_on=now() WHERE user_memory_id=$1::bigint AND users_master_id=$2::bigint AND status='active' RETURNING is_pinned`, [a.id, userId]);
    if (!old) continue;
    await insert(userId, { category: a.category, content: a.content, source: "extracted", pinned: old.is_pinned, chatId, messageId, quote: a.quote, supersedes: a.id });
    updated++;
  }
  if (added) await enforceCap(userId);
  return { added, updated };
}

/**
 * Housekeeping, run by the worker:
 *  - a memory nobody has confirmed for 180 days expires (pinned ones never do)
 *  - a memory deleted more than 30 days ago is removed from the database for good,
 *    together with the older versions it replaced
 */
export async function cleanupMemories(): Promise<{ expired: number; purged: number }> {
  const expired = await q(`UPDATE user_memory SET status='expired', modified_on=now() WHERE status='active' AND is_pinned=false AND last_confirmed_on < now() - interval '180 days' RETURNING user_memory_id`);
  // Rows that point at a row being removed lose the pointer first (history of a deleted memory goes with it).
  const gone = `SELECT user_memory_id FROM user_memory WHERE is_deleted=true AND modified_on < (now() - interval '30 days')::timestamp`;
  await q(`UPDATE user_memory SET supersedes_id=NULL WHERE supersedes_id IN (${gone})`);
  const purged = await q(`DELETE FROM user_memory WHERE user_memory_id IN (${gone}) RETURNING user_memory_id`);
  return { expired: expired.length, purged: purged.length };
}
