/**
 * POST /api/chat — the model call. Everything that matters for cost and
 * access is decided here, on the server, from the database:
 *   approved + switched on, credits not paused, personal credit, team budget,
 *   company credit, daily message cap, model allowed for the team.
 *
 * Body: { chatId, model, prompt, attachments?: ContentBlock[] }
 *   prompt      = the user's last turn with any skill template applied
 *   attachments = image / document / text blocks for that turn (bytes stay in the browser for now)
 *
 * Streams NDJSON: {t:"start",messageId} · {t:"text",text} · {t:"done",usage} · {t:"error",message,code}
 */
import Anthropic from "@anthropic-ai/sdk";
import { anthropic } from "@/lib/server/anthropic";
import { requireApproved, errorResponse, HttpError } from "@/lib/server/auth";
import { q, one } from "@/lib/server/db";
import { companySettings, insertMessage, listMessages, loadChat, recordUsage, spendSnapshot } from "@/lib/server/repo";

export const runtime = "nodejs";
export const maxDuration = 300;

interface Body { chatId: string; model: string; prompt: string; attachments?: Anthropic.ContentBlockParam[] }
const ALLOWED_BLOCKS = new Set(["text", "image", "document"]);

export async function POST(req: Request) {
  let me, body: Body;
  try {
    me = await requireApproved();
    body = (await req.json()) as Body;
  } catch (e) { return errorResponse(e); }

  const enc = new TextEncoder();
  const line = (o: unknown) => enc.encode(JSON.stringify(o) + "\n");

  try {
    const chat = await loadChat(body.chatId, me.id);
    if (!chat) throw new HttpError(404, "Chat not found");
    const model = await one<{ model_code: string; founder_only: boolean; input_price_per_1m: string; output_price_per_1m: string }>(
      `SELECT model_code, founder_only, input_price_per_1m, output_price_per_1m FROM ai_model_master WHERE model_code=$1 AND is_deleted=false AND is_active=true`, [body.model]);
    if (!model) throw new HttpError(400, "Unknown model");
    if (model.founder_only && me.type !== "founder") throw new HttpError(403, "That model is not available for your team");
    if (body.attachments?.some((b) => !ALLOWED_BLOCKS.has(b.type))) throw new HttpError(400, "Unsupported attachment");

    // ---- caps, all from the database ----
    const [company, snap, team] = await Promise.all([
      companySettings(),
      spendSnapshot(me.id, me.type),
      one<{ monthly_budget_usd: string; system_prompt: string }>(`SELECT monthly_budget_usd, system_prompt FROM user_type_master WHERE type_code=$1`, [me.type]),
    ]);
    if (me.creditsPaused) throw new HttpError(402, "Your credits are paused by an admin. Your chats are safe; ask an admin to resume.", "paused");
    if (me.creditBudgetUsd > 0 && snap.userUsd >= me.creditBudgetUsd) throw new HttpError(402, `You have used your $${me.creditBudgetUsd} credit for this month. Ask an admin for more.`, "user-credit");
    if (Number(team?.monthly_budget_usd ?? 0) > 0 && snap.teamUsd >= Number(team!.monthly_budget_usd)) throw new HttpError(402, "Your team's monthly budget is used up. Ask an admin to reallocate.", "team-budget");
    if (snap.companyUsd >= company.monthlyCreditUsd) throw new HttpError(402, "The company's monthly credit is used up.", "company-credit");
    if (snap.todayMessages > company.dailyMessageCap) throw new HttpError(429, `You've reached today's limit of ${company.dailyMessageCap} messages. It resets at midnight.`, "daily-cap");

    // ---- conversation from the database ----
    const history = (await listMessages(chat.id)).filter((m) => !(m.role === "assistant" && !m.content.trim()));
    const lastUser = [...history].reverse().find((m) => m.role === "user");
    if (!lastUser) throw new HttpError(400, "Nothing to reply to");
    const messages: Anthropic.MessageParam[] = history.map((m) => {
      if (m.id !== lastUser.id) return { role: m.role, content: m.content || "(empty)" };
      const blocks: Anthropic.ContentBlockParam[] = [...(body.attachments ?? []), { type: "text", text: body.prompt || m.content || "(see attachment)" }];
      return { role: "user", content: blocks.length === 1 ? body.prompt : blocks };
    });
    // Merge consecutive same-role turns (edits/regenerates can leave two user turns in a row).
    const merged: Anthropic.MessageParam[] = [];
    for (const m of messages) {
      const prev = merged[merged.length - 1];
      if (prev && prev.role === m.role) {
        const a = Array.isArray(prev.content) ? prev.content : [{ type: "text" as const, text: prev.content }];
        const b = Array.isArray(m.content) ? m.content : [{ type: "text" as const, text: m.content }];
        prev.content = [...a, ...b];
      } else merged.push({ ...m });
    }

    const system = [team?.system_prompt ?? "", me.personalInstructions?.trim() ? `PERSONAL PREFERENCES OF THIS USER\n${me.personalInstructions.trim()}` : ""].filter(Boolean).join("\n\n");
    const assistant = await insertMessage({ chatId: chat.id, userId: me.id, role: "assistant", content: "", model: model.model_code });
    const startedAt = new Date();
    const inPrice = Number(model.input_price_per_1m), outPrice = Number(model.output_price_per_1m);

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let acc = "";
        let usage: { input: number; output: number; cacheRead: number } | null = null;
        let errorMsg: string | null = null;
        controller.enqueue(line({ t: "start", messageId: assistant.id }));
        try {
          const client = anthropic();
          const common = { model: model.model_code, max_tokens: 16000, system: system || undefined, messages: merged };
          const onText = (text: string) => { acc += text; controller.enqueue(line({ t: "text", text })); };
          let final: Anthropic.Message | Anthropic.Beta.BetaMessage;
          if (model.model_code === "claude-haiku-5-5") {
            const s = client.messages.stream(common);
            req.signal.addEventListener("abort", () => s.abort(), { once: true });
            s.on("text", onText);
            final = await s.finalMessage();
          } else {
            const s = client.beta.messages.stream({ ...common, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });
            req.signal.addEventListener("abort", () => s.abort(), { once: true });
            s.on("text", onText);
            final = await s.finalMessage();
          }
          if (final.stop_reason === "refusal") { const t = "\n\n_I can't help with that request._"; acc += t; controller.enqueue(line({ t: "text", text: t })); }
          usage = { input: final.usage.input_tokens, output: final.usage.output_tokens, cacheRead: final.usage.cache_read_input_tokens ?? 0 };
        } catch (err) {
          if (!req.signal.aborted) errorMsg = describe(err);
        }
        const stopped = req.signal.aborted;
        // Partial replies still cost tokens: estimate when the provider could not report.
        const est = usage ?? { input: Math.ceil((system.length + JSON.stringify(merged).length) / 4), output: Math.ceil(acc.length / 4), cacheRead: 0 };
        const costUsd = (est.input * inPrice + est.output * outPrice) / 1_000_000;
        const content = errorMsg && !acc ? `> ⚠️ ${errorMsg}` : errorMsg ? `${acc}\n\n> ⚠️ ${errorMsg}` : acc;
        try {
          await q(`UPDATE chat_messages SET content=$2, is_stopped=$3, modified_on=now() WHERE chat_messages_id=$1::bigint`, [assistant.id, content, stopped || !!errorMsg]);
          if (acc || usage) await recordUsage({ userId: me.id, type: me.type, model: model.model_code, messageId: assistant.id, prompt: body.prompt, response: acc, inputTokens: est.input, outputTokens: est.output, cacheRead: est.cacheRead, costUsd, startedAt, status: stopped ? "stopped" : errorMsg ? "error" : usage ? "ok" : "estimated" });
        } catch (e) { console.error("usage write failed", e); }
        if (!stopped) {
          if (errorMsg) controller.enqueue(line({ t: "error", message: errorMsg }));
          controller.enqueue(line({ t: "done", usage: { ...est, costUsd, model: model.model_code } }));
        }
        try { controller.close(); } catch {}
      },
    });
    return new Response(stream, { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" } });
  } catch (e) { return errorResponse(e); }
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
