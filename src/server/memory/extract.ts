import "server-only";
/**
 * Memory extraction: a background job, never part of a chat request.
 *
 * Once a chat has been quiet for a while, its new messages are read by a small
 * model, which proposes facts worth keeping. The proposals are checked by
 * rules.ts (the person's own words must back each one) and only then stored.
 * A chat is read once: last_extracted_message_id marks how far.
 */
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { anthropic } from "../anthropic";
import { q, one, withTransaction } from "../db";
import { TODAY } from "../billing/period";
import { costUsd, pricesFromRow, promptTokens, usageFromApi, type TokenUsage } from "../billing/pricing";
import { applyVerdict, listMemories } from "./store";
import { EXTRACTION_SCHEMA, EXTRACTION_SYSTEM, extractionInput, validateCandidates } from "./rules";

/** The small, cheap model that reads conversations. It needs a row in ai_model_master to be priced. */
export const EXTRACTION_MODEL = "claude-haiku-5-5";

const Reply = z.object({ operations: z.array(z.object({ op: z.string(), id: z.string().nullable().optional(), category: z.string(), content: z.string(), quote: z.string() })).max(50) });

export interface ExtractionReport { chats: number; added: number; updated: number; rejected: number; failed: number }

/** Reads up to `limit` chats that have been quiet for `idleMinutes` and have unread messages. */
export async function extractPending(opts: { idleMinutes: number; limit: number }): Promise<ExtractionReport> {
  const due = await q<{ chat_master_id: string }>(`
    SELECT c.chat_master_id FROM chat_master c JOIN users_master u ON u.users_master_id=c.users_master_id
    WHERE c.is_deleted=false AND c.is_temporary=false AND u.is_deleted=false AND u.memory_enabled=true
      AND COALESCE(c.last_message_on, c.created_on) <= (now() - ($1::int * interval '1 minute'))::timestamp
      AND EXISTS (SELECT 1 FROM chat_messages m WHERE m.chat_master_id=c.chat_master_id AND m.role='user' AND m.is_deleted=false AND m.chat_messages_id > COALESCE(c.last_extracted_message_id,0))
      AND NOT EXISTS (SELECT 1 FROM chat_messages m WHERE m.chat_master_id=c.chat_master_id AND m.status='streaming' AND m.is_deleted=false)
    ORDER BY COALESCE(c.last_message_on, c.created_on) LIMIT $2::int`, [opts.idleMinutes, opts.limit]);
  const report: ExtractionReport = { chats: 0, added: 0, updated: 0, rejected: 0, failed: 0 };
  for (const c of due) {
    try {
      const r = await extractChat(c.chat_master_id);
      if (!r) continue;
      report.chats++; report.added += r.added; report.updated += r.updated; report.rejected += r.rejected;
    } catch (e) {
      report.failed++;
      console.error(`memory extraction failed for chat ${c.chat_master_id}:`, e instanceof Error ? e.message : e);
    }
  }
  return report;
}

/** Reads one chat's unread messages. Returns null when another worker has it or there is nothing to read. */
export async function extractChat(chatId: string): Promise<{ added: number; updated: number; rejected: number } | null> {
  // 1. Claim: take the unread messages and move the mark past them, in one short transaction.
  //    The mark is what stops a second worker (or the next pass) from reading the same messages.
  //    No lock is held while the model runs, so the person can keep chatting.
  const claim = await withTransaction(async () => {
    const chat = await one<{ users_master_id: string; mark: string; type_id: string | null }>(`
      SELECT c.users_master_id, COALESCE(c.last_extracted_message_id,0) AS mark, u.user_type_master_id AS type_id
      FROM chat_master c JOIN users_master u ON u.users_master_id=c.users_master_id
      WHERE c.chat_master_id=$1::bigint AND c.is_deleted=false AND c.is_temporary=false AND u.memory_enabled=true FOR UPDATE OF c SKIP LOCKED`, [chatId]);
    if (!chat) return null;
    const rows = await q<{ chat_messages_id: string; role: "user" | "assistant"; content: string }>(`
      SELECT chat_messages_id, role, content FROM chat_messages
      WHERE chat_master_id=$1::bigint AND is_deleted=false AND chat_messages_id > $2::bigint AND (role='user' OR status IN ('complete','stopped','truncated'))
      ORDER BY chat_messages_id`, [chatId, chat.mark]);
    if (!rows.length) return null;
    const last = rows[rows.length - 1].chat_messages_id;
    await q(`UPDATE chat_master SET last_extracted_message_id=$2::bigint WHERE chat_master_id=$1::bigint`, [chatId, last]);
    return { ...chat, rows, last };
  });
  if (!claim) return null;

  // Only what the person typed is evidence: chat_messages.content of user rows, never file contents or built prompts.
  const userTexts = claim.rows.filter((r) => r.role === "user").map((r) => r.content).filter((t) => t.trim());
  if (!userTexts.length) return { added: 0, updated: 0, rejected: 0 };

  // 2. Ask the model, outside any transaction.
  const existing = await listMemories(claim.users_master_id);
  let message: Anthropic.Message;
  try {
    message = await anthropic().messages.create({
      model: EXTRACTION_MODEL,
      max_tokens: 4_000,
      system: EXTRACTION_SYSTEM,
      messages: [{ role: "user", content: extractionInput(existing, claim.rows.map((r) => ({ role: r.role, text: r.content }))) }],
      output_config: { format: { type: "json_schema", schema: EXTRACTION_SCHEMA } },
    });
  } catch (e) {
    // The service could not be reached or was busy: put the mark back so a later pass reads these messages.
    // Any other refusal is permanent for this request, so the messages stay marked as read rather than being retried forever.
    if (e instanceof Anthropic.APIError && (e.status === undefined || e.status === 429 || e.status >= 500))
      await q(`UPDATE chat_master SET last_extracted_message_id=$2::bigint WHERE chat_master_id=$1::bigint AND last_extracted_message_id=$3::bigint`, [chatId, claim.mark, claim.last]);
    throw e;
  }

  // 3. Record the cost and store what passes the rules.
  const text = message.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map((b) => b.text).join("");
  return withTransaction(async () => {
    await logUsage(claim.users_master_id, claim.type_id, usageFromApi(message.usage));
    let parsed: z.infer<typeof Reply>;
    try { parsed = Reply.parse(JSON.parse(text)); }
    catch { console.error(`memory extraction for chat ${chatId} returned something that is not the expected JSON`); return { added: 0, updated: 0, rejected: 0 }; }
    // The list may have changed while the model ran (the person edited their memories): check against the current one.
    const verdict = validateCandidates(parsed.operations.map((o) => ({ ...o, id: o.id ?? null })), userTexts, await listMemories(claim.users_master_id));
    const { added, updated } = await applyVerdict(claim.users_master_id, chatId, claim.last, verdict);
    return { added, updated, rejected: verdict.rejected.length };
  });
}

/** Extraction is paid by the company and shown under the person's team; it never counts against the person's own credit. */
async function logUsage(userId: string, typeId: string | null, usage: TokenUsage) {
  const price = await one<Parameters<typeof pricesFromRow>[0] & { ai_model_master_id: string }>(
    `SELECT ai_model_master_id, input_price_per_1m, output_price_per_1m, cache_read_price_per_1m, cache_write_5m_price_per_1m, cache_write_1h_price_per_1m, long_prompt_threshold, long_prompt_multiplier FROM ai_model_master WHERE model_code=$1 AND is_deleted=false`, [EXTRACTION_MODEL]);
  if (!price) { console.error(`no price row for ${EXTRACTION_MODEL}; memory extraction usage was not recorded`); return; }
  await q(`
    INSERT INTO ai_request_logs (users_master_id, ai_model_master_id, served_model_id, user_type_master_id, kind, request_payload, request_tokens, response_tokens, cache_read_tokens, cache_write_5m_tokens, cache_write_1h_tokens, cost_usd, status, request_time, response_time, log_date, created_by, created_on)
    VALUES ($1::bigint,$2::bigint,$2::bigint,$3::bigint,'memory','',$4,$5,$6,$7,$8,$9,'ok',now(),now(),${TODAY},$1::bigint,now())`,
    [userId, price.ai_model_master_id, typeId, promptTokens(usage), usage.output, usage.cacheRead, usage.cacheWrite5m, usage.cacheWrite1h, costUsd(usage, pricesFromRow(price))]);
}
