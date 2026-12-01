/**
 * POST /api/chat — one call that stores the user's turn and streams the reply.
 * Everything that matters for cost, access and what the model sees is decided
 * here, on the server, from the database:
 *   approved + switched on, credits not paused, personal credit, team budget,
 *   company credit, daily message cap, model allowed for the team, the skill
 *   template, and the conversation history.
 *
 * The reply does not depend on the browser staying connected. Its text is
 * saved every few seconds while it is written, and closing the tab or losing
 * the network does not stop it; only POST /api/chat/stop does. The browser
 * reads the finished reply from GET /api/messages/{id} when it comes back.
 *
 * Money is held before the model is called (a reservation) and replaced by the
 * real cost when the reply ends, so parallel requests cannot overshoot a budget.
 *
 * Body (see `chatSend` in src/server/schemas.ts):
 *   { chatId, requestId, model, content, skillId?, skillIds?, fileIds?, replaceFrom?, regenerate? }
 *   content          = the user's own text; the skill template is applied here, never in the browser
 *   requestId        = idempotency key; the same id sent twice yields one reply and one charge
 *   replaceFrom      = edit: soft-delete that message and everything after it, then send
 *   regenerate       = answer the last user message again
 *   fileIds          = files already uploaded through POST /api/files; the server reads them from its own storage
 *
 * Streams NDJSON: {t:"start",messageId,userMessageId} · {t:"text",text} · {t:"tool",name} · {t:"done",usage,status,stopReason} · {t:"error",message,code}
 *   "tool" is sent when the model looks something up in the person's earlier chats before answering.
 */
import Anthropic from "@anthropic-ai/sdk";
import { anthropic } from "@/server/anthropic";
import { requireApproved, errorResponse, HttpError } from "@/server/auth";
import { q, one, withTransaction } from "@/server/db";
import { chatPromptSnapshot, companySettings, deleteMessagesFrom, findReplyByRequestId, finishReply, insertMessage, listHistory, loadChat, loadSkillFor } from "@/server/repo";
import { checkAndEstimate, holdReservation } from "@/server/billing/reserve";
import { attemptsFromApi, costUsd as costOf, estimatedUsage, priceAttempts, pricesFromRow, promptTokens, type Attempt, type Prices, type TokenUsage } from "@/server/billing/pricing";
import { chatSend, parseBody } from "@/server/schemas";
import { generationSlot, rateLimit, trackGeneration, untrackGeneration } from "@/server/guard";
import { buildUserBlocks, COMPACTION_INSTRUCTIONS, fileRefIds, replyStatus, toMessages, type StoredBlock } from "@/server/chat/prompt";
import { attachFiles, resolveFileBlocks } from "@/server/files/service";
import { memorySnapshot } from "@/server/memory/store";
import { searchPastChats } from "@/server/chat/recall";
import { MAX_TOOL_ROUNDS, RECALL_TOOL, RECALL_TOOL_NAME } from "@/server/chat/recall-rules";

export const runtime = "nodejs";
export const maxDuration = 300;

const NDJSON = { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" };
const enc = new TextEncoder();
const line = (o: unknown) => enc.encode(JSON.stringify(o) + "\n");

export async function POST(req: Request) {
  // A slot among the replies being written at once. Freed when this reply ends, or at once if the request is refused first.
  let release: (() => void) | null = null;
  try {
    const me = await requireApproved();
    const body = await parseBody(req, chatSend);
    rateLimit("chat", me.id);

    // ---- a retried send returns the reply it already produced ----
    const prior = await findReplyByRequestId(body.requestId, me.id);
    if (prior) {
      if (prior.chat_master_id !== body.chatId) throw new HttpError(409, "That request id was already used", "duplicate");
      if (prior.status === "streaming") throw new HttpError(409, "That message is still being answered", "in-progress");
      return new Response(new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(line({ t: "start", messageId: prior.chat_messages_id }));
          if (prior.content) c.enqueue(line({ t: "text", text: prior.content }));
          c.enqueue(line({ t: "done", status: prior.status, stopReason: prior.stop_reason }));
          c.close();
        },
      }), { headers: NDJSON });
    }

    release = await generationSlot();
    const chat = await loadChat(body.chatId, me.id);
    if (!chat) throw new HttpError(404, "Chat not found");
    const model = await one<{ model_code: string; founder_only: boolean; input_price_per_1m: string; output_price_per_1m: string; cache_read_price_per_1m: string; cache_write_5m_price_per_1m: string; cache_write_1h_price_per_1m: string; long_prompt_threshold: number | null; long_prompt_multiplier: string; compaction_trigger: number | null }>(
      `SELECT model_code, founder_only, input_price_per_1m, output_price_per_1m, cache_read_price_per_1m, cache_write_5m_price_per_1m, cache_write_1h_price_per_1m, long_prompt_threshold, long_prompt_multiplier, compaction_trigger FROM ai_model_master WHERE model_code=$1 AND is_deleted=false AND is_active=true`, [body.model]);
    if (!model) throw new HttpError(400, "Unknown model");
    if (model.founder_only && me.type !== "founder") throw new HttpError(403, "That model is not available for your team");

    const [company, team] = await Promise.all([
      companySettings(),
      one<{ system_prompt: string }>(`SELECT system_prompt FROM user_type_master WHERE type_code=$1`, [me.type]),
    ]);
    const prices = pricesFromRow(model);

    // ---- the user's turn, built and stored on the server ----
    let turn: { userMessageId: string; assistantId: string };
    try {
      turn = await withTransaction(async () => {
        // ---- limits, all from the database; this locks the person's quota row until the money is held ----
        const estimate = await checkAndEstimate({ userId: me.id, type: me.type, chatId: chat.id, creditsPaused: me.creditsPaused, addsMessage: !body.regenerate, newChars: body.content.length, company, prices });
        let userMessageId: string;
        if (body.regenerate) {
          const last = (await listHistory(chat.id)).findLast((m) => m.role === "user");
          if (!last) throw new HttpError(400, "Nothing to reply to");
          await deleteMessagesFrom(chat.id, last.id, me.id, false);
          if (!last.contentBlocks?.length) {
            // A message saved before blocks were stored: rebuild it once from its text and skill.
            const skill = last.skillId ? await loadSkillFor(last.skillId, me.type) : null;
            await q(`UPDATE chat_messages SET content_blocks=$2::jsonb WHERE chat_messages_id=$1::bigint`, [last.id, JSON.stringify(buildUserBlocks({ text: last.content, template: skill?.prompt_template }))]);
          }
          userMessageId = last.id;
        } else {
          if (!body.content.trim() && !body.fileIds.length) throw new HttpError(400, "Nothing to send");
          if (body.replaceFrom) {
            const own = await one(`SELECT 1 FROM chat_messages WHERE chat_messages_id=$1::bigint AND chat_master_id=$2::bigint`, [body.replaceFrom, chat.id]);
            if (!own) throw new HttpError(404, "Message not found");
            await deleteMessagesFrom(chat.id, body.replaceFrom, me.id);
          }
          // One skill or up to three together; each is checked against the sender's team.
          const skillIds = [...new Set(body.skillIds ?? (body.skillId ? [body.skillId] : []))];
          const skills: { name: string; template: string }[] = [];
          for (const sid of skillIds) {
            const skill = await loadSkillFor(sid, me.type);
            if (!skill) throw new HttpError(400, "That skill is not available for your team");
            skills.push({ name: skill.skill_name, template: skill.prompt_template });
          }
          const saved = await insertMessage({ chatId: chat.id, userId: me.id, role: "user", content: body.content, skillIds });
          userMessageId = saved.id;
          // Files are stored as references to the person's own uploads; their content is read from our storage on every request.
          const attached = await attachFiles(me.id, saved.id, body.fileIds);
          await q(`UPDATE chat_messages SET content_blocks=$2::jsonb WHERE chat_messages_id=$1::bigint`, [saved.id, JSON.stringify(buildUserBlocks({ text: body.content, skills, fileIds: attached }))]);
        }
        const assistant = await insertMessage({ chatId: chat.id, userId: me.id, role: "assistant", content: "", model: model.model_code, status: "streaming", requestId: body.requestId });
        await holdReservation({ userId: me.id, type: me.type, model: model.model_code, messageId: assistant.id, requestId: body.requestId, estimate });
        return { userMessageId, assistantId: assistant.id };
      });
    } catch (e) {
      // Two identical sends raced; the unique request id let only one through.
      if ((e as { code?: string })?.code === "23505") throw new HttpError(409, "That message is already being answered", "in-progress");
      throw e;
    }

    let messages: Anthropic.MessageParam[] = [];
    // ---- the cached prefix: most stable first ----
    // 1. The team prompt as it was when this chat started: the same bytes for every chat of the team
    //    started on that prompt, so one cache entry serves them all. Kept for an hour.
    // 2. This person's instructions and what is remembered about them, both as they were when the chat started.
    // 3. The conversation; the top-level cache_control below moves a breakpoint to its end each turn.
    // Nothing that changes per request (dates, ids) may ever be added to these blocks.
    const snap0 = await chatPromptSnapshot(chat.id, team?.system_prompt ?? "", me.personalInstructions?.trim() ?? "", () => memorySnapshot(me.id));
    const system: Anthropic.TextBlockParam[] = [];
    if (snap0.teamPrompt.trim()) system.push({ type: "text", text: snap0.teamPrompt, cache_control: { type: "ephemeral", ttl: "1h" } });
    const personal = [snap0.instructions.trim() ? `PERSONAL PREFERENCES OF THIS USER\n${snap0.instructions.trim()}` : "", snap0.memory.trim()].filter(Boolean).join("\n\n");
    if (personal) system.push({ type: "text", text: personal });
    const systemChars = system.reduce((n, b) => n + b.text.length, 0);

    // From here the reply owns the slot; the catch below must not free it a second time.
    const done = release; release = null;
    // Only an explicit Stop ends the reply early. The browser disconnecting does not.
    const abort = new AbortController();
    trackGeneration(turn.assistantId, me.id, abort);

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let acc = "";
        // Save what has been written so far every few seconds, and keep the budget reservation alive while we do.
        let saved = "", saving: Promise<unknown> = Promise.resolve();
        const beat = setInterval(() => {
          saving = saving.then(async () => {
            if (acc !== saved) { const text = acc; await q(`UPDATE chat_messages SET content=$2, heartbeat_on=now() WHERE chat_messages_id=$1::bigint AND status='streaming'`, [turn.assistantId, text]); saved = text; }
            else await q(`UPDATE chat_messages SET heartbeat_on=now() WHERE chat_messages_id=$1::bigint AND status='streaming'`, [turn.assistantId]);
            await q(`UPDATE ai_request_logs SET expires_on=now() + interval '2 minutes' WHERE chat_messages_id=$1::bigint AND status='reserved'`, [turn.assistantId]);
          }).catch((e) => console.error("saving the partial reply failed", e));
        }, 3_000);
        let usage: TokenUsage | null = null;
        let realCost = 0;
        let servedModel: string | null = null;
        let unpriced = false;
        let stopReason: string | null = null;
        let errorMsg: string | null = null;
        /** Set when the provider summarised the older conversation in this reply. */
        let summary: StoredBlock | null = null;
        const send = (o: unknown) => { try { controller.enqueue(line(o)); } catch { /* the browser went away */ } };
        send({ t: "start", messageId: turn.assistantId, userMessageId: turn.userMessageId });
        try {
          const client = anthropic();
          // The conversation from the database, exactly as stored, with each file turned into model input.
          const rows = await listHistory(chat.id);
          messages = toMessages(rows, await resolveFileBlocks(me.id, fileRefIds(rows)));
          // The model may look things up in the person's earlier chats. Like memory, this is off in a temporary chat
          // and when the person has switched memory off. The tool list never changes within a chat (it is part of the cached prefix).
          const recall = !chat.temporary && (me.memoryEnabled ?? true);
          let convo: Anthropic.MessageParam[] = messages;
          const attempts: Attempt[] = [];
          const onText = (text: string) => { acc += text; send({ t: "text", text }); };
          // Optional features, each behind its own beta flag:
          //  - fallback: another model answers when this one declines (not offered for Haiku)
          //  - compaction: past the model's trigger, the provider summarises the older conversation
          const fallback = model.model_code !== "claude-haiku-5-5";
          const compact = model.compaction_trigger;
          let final: Anthropic.Message | Anthropic.Beta.BetaMessage;
          for (let round = 0; ; round++) {
          const common = { model: model.model_code, max_tokens: 16000, system: system.length ? system : undefined, messages: convo, cache_control: { type: "ephemeral" as const }, ...(recall ? { tools: [RECALL_TOOL] } : {}) };
          if (!fallback && !compact) {
            const s = client.messages.stream(common);
            abort.signal.addEventListener("abort", () => s.abort(), { once: true });
            s.on("text", onText);
            final = await s.finalMessage();
          } else {
            const s = client.beta.messages.stream({
              ...common,
              betas: [...(fallback ? ["server-side-fallback-2026-07-01"] : []), ...(compact ? ["compact-2026-01-12"] : [])],
              ...(fallback ? { fallbacks: "default" as const } : {}),
              ...(compact ? { context_management: { edits: [{ type: "compact_20260112" as const, trigger: { type: "input_tokens" as const, value: compact }, instructions: COMPACTION_INSTRUCTIONS }] } } : {}),
            });
            abort.signal.addEventListener("abort", () => s.abort(), { once: true });
            s.on("text", onText);
            final = await s.finalMessage();
          }
          attempts.push(...attemptsFromApi(final));
          // The model asked to search earlier chats: run the search for the signed-in person and let it continue.
          const calls = (final.content as { type: string; id?: string; name?: string; input?: unknown }[]).filter((b) => b.type === "tool_use");
          if (final.stop_reason !== "tool_use" || !calls.length || round >= MAX_TOOL_ROUNDS || abort.signal.aborted) break;
          send({ t: "tool", name: RECALL_TOOL_NAME });
          const results = await Promise.all(calls.map(async (c) => {
            const query = c.name === RECALL_TOOL_NAME && typeof (c.input as { query?: unknown })?.query === "string" ? (c.input as { query: string }).query : null;
            if (query === null) return { type: "tool_result" as const, tool_use_id: c.id!, content: "That tool is not available.", is_error: true };
            try { return { type: "tool_result" as const, tool_use_id: c.id!, content: await searchPastChats(me.id, chat.id, query) }; }
            catch (e) { console.error("searching past chats failed", e); return { type: "tool_result" as const, tool_use_id: c.id!, content: "The search failed. Tell the person you could not look it up.", is_error: true }; }
          }));
          // The model's own turn goes back exactly as it was returned, followed by every result in one message.
          convo = [...convo, { role: "assistant", content: final.content as unknown as Anthropic.ContentBlockParam[] }, { role: "user", content: results }];
          if (acc && !/\n\n$/.test(acc)) onText("\n\n");
          }
          summary = ((final.content as { type: string }[]).find((b) => b.type === "compaction") as StoredBlock | undefined) ?? null;
          stopReason = final.stop_reason;
          if (final.stop_reason === "refusal") onText("\n\n_I can't help with that request._");
          // One price per attempt: when a fallback model took over, its tokens are billed at its own prices.
          // A reply that searched first is several model calls; all of them are charged.
          const billed = priceAttempts(attempts, await modelPrices(), prices);
          usage = billed.usage; realCost = billed.costUsd; servedModel = final.model; unpriced = billed.unpriced.length > 0;
          if (unpriced) console.error("no price row for model(s)", billed.unpriced, "- billed at the requested model's prices");
        } catch (err) {
          if (!abort.signal.aborted) errorMsg = describe(err);
        }
        clearInterval(beat);
        await saving;
        const stopped = abort.signal.aborted;
        const status = replyStatus({ stopped, errored: !!errorMsg, stopReason });
        // Partial replies still cost tokens: estimate when the provider could not report.
        const est = usage ?? estimatedUsage(systemChars + JSON.stringify(messages).length, acc.length);
        const costUsd = usage ? realCost : costOf(est, prices);
        const content = errorMsg && !acc ? `> ⚠️ ${errorMsg}` : errorMsg ? `${acc}\n\n> ⚠️ ${errorMsg}` : acc;
        const charged = !!(acc || usage);
        try {
          await finishReply(
            // A summary is stored with the reply and sent back unchanged; later requests start from it.
            { messageId: turn.assistantId, content, status, stopReason, contentBlocks: summary && acc && !errorMsg ? [summary, { type: "text", text: acc }] : null },
            charged ? { userId: me.id, model: model.model_code, servedModel, usage: est, costUsd, status: stopped ? "stopped" : errorMsg ? "error" : usage && !unpriced ? "ok" : "estimated" } : null,
          );
        } catch (e) { console.error("saving the reply failed", e); }
        untrackGeneration(turn.assistantId);
        done();
        {
          if (errorMsg) send({ t: "error", message: errorMsg });
          send({ t: "done", usage: { input: promptTokens(est), output: est.output, cacheRead: est.cacheRead, costUsd: charged ? costUsd : 0, model: model.model_code }, status, stopReason });
        }
        try { controller.close(); } catch {}
      },
    });
    return new Response(stream, { headers: NDJSON });
  } catch (e) { release?.(); return errorResponse(e); }
}

/** Prices of every model, by model code (a fallback can be answered by any of them). */
async function modelPrices(): Promise<(code: string) => Prices | undefined> {
  const rows = await q<Parameters<typeof pricesFromRow>[0] & { model_code: string }>(
    `SELECT model_code, input_price_per_1m, output_price_per_1m, cache_read_price_per_1m, cache_write_5m_price_per_1m, cache_write_1h_price_per_1m, long_prompt_threshold, long_prompt_multiplier FROM ai_model_master WHERE is_deleted=false`);
  const map = new Map(rows.map((r) => [r.model_code, pricesFromRow(r)]));
  return (code) => map.get(code);
}

function describe(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) return "The model key was rejected. Check ANTHROPIC_API_KEY in .env.local.";
  if (err instanceof Anthropic.PermissionDeniedError) return "This key is not allowed to use that model.";
  if (err instanceof Anthropic.RateLimitError) return "The model is busy right now. Try again in a few seconds.";
  if (err instanceof Anthropic.BadRequestError) {
    if (err.message.includes("anthropic-workspace-id")) return "The model key needs a workspace. Set ANTHROPIC_WORKSPACE_ID in .env.local.";
    return `The model rejected the request: ${err.message}`;
  }
  if (err instanceof Anthropic.APIConnectionError) return "Could not reach the model service. Check your connection.";
  if (err instanceof Anthropic.APIError) return `Model error (${err.status}): ${err.message}`;
  if (err instanceof Error) return err.message;
  return "Something went wrong.";
}
