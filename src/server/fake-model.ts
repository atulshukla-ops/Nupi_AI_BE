import "server-only";
/**
 * A stand-in for the Claude client, used only by automated tests and by local
 * development without an API key (FAKE_MODEL=1, never in production). It
 * costs nothing and behaves predictably, so tests can check everything around
 * the model call: streaming, saving, charging, caching fields, Stop, budgets.
 *
 * The reply describes what the model was sent, so a test can assert on it:
 *   FAKE[model=… turns=N docs=N images=N system=N] <last user text>
 *
 * Markers in the last user text change the behaviour:
 *   [slow]    a long reply (about 12 seconds)      [medium]  about 3 seconds
 *   [long]    ends with stop_reason "max_tokens"   [fail]    the call throws
 *   [fallback] another model answers (usage.iterations with two attempts)
 *   [recall: words]  if the search tool is offered, it searches earlier chats for the words first,
 *                    then answers with "RECALLED: <what the search returned>"
 */
import type Anthropic from "@anthropic-ai/sdk";

type Msg = Anthropic.MessageParam;
interface Params {
  model: string; system?: string | Anthropic.TextBlockParam[]; messages: Msg[];
  context_management?: { edits?: { type: string; trigger?: { value?: number } }[] };
  tools?: { name: string }[];
}

const blocks = (m: Msg) => (typeof m.content === "string" ? [{ type: "text" as const, text: m.content }] : m.content);
const chars = (p: Params) =>
  (typeof p.system === "string" ? p.system.length : (p.system ?? []).reduce((n, b) => n + b.text.length, 0)) +
  p.messages.reduce((n, m) => n + JSON.stringify(m.content).length, 0);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fakeStream(p: Params) {
  const last = [...p.messages].reverse().find((m) => m.role === "user");
  const lastText = last ? blocks(last).filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join(" ") : "";
  const all = p.messages.filter((m) => m.role === "user").flatMap(blocks);
  const systemChars = typeof p.system === "string" ? p.system.length : (p.system ?? []).reduce((n, b) => n + b.text.length, 0);
  const head = `FAKE[model=${p.model} turns=${p.messages.length} docs=${all.filter((b) => b.type === "document").length} images=${all.filter((b) => b.type === "image").length} system=${systemChars}] `;
  const steps = lastText.includes("[slow]") ? 120 : lastText.includes("[medium]") ? 30 : 6;
  const words = [head, ...Array.from({ length: steps }, (_, i) => (i === 0 ? lastText.slice(0, 200) : ` word${i}`))];

  // Tool use, as the real API does it: first a turn that asks for the search, then (given the result) the answer.
  const wanted = /\[recall: ([^\]]+)\]/.exec(lastText)?.[1];
  const canSearch = !!p.tools?.some((t) => t.name === "search_past_chats");
  const lastMsg = p.messages[p.messages.length - 1];
  const toolResult = lastMsg?.role === "user" && Array.isArray(lastMsg.content) ? (lastMsg.content as { type: string; content?: unknown }[]).find((b) => b.type === "tool_result") : undefined;
  if (toolResult) words.splice(0, words.length, head, `RECALLED: ${String(toolResult.content).slice(0, 600)}`);
  const asksTool = !!wanted && canSearch && !toolResult;
  if (asksTool) words.splice(0, words.length, "Let me check our earlier conversations.");

  let aborted = false;
  const listeners: ((t: string) => void)[] = [];
  const run = (async (): Promise<Anthropic.Message> => {
    if (lastText.includes("[fail]")) { await sleep(20); throw new Error("The fake model was asked to fail"); }
    let text = "";
    for (const w of words) {
      if (aborted) throw new Error("Request was aborted.");
      await sleep(steps > 6 ? 100 : 15);
      text += w;
      for (const l of listeners) l(w);
    }
    if (aborted) throw new Error("Request was aborted.");
    // A believable usage: after the first turn most of the prompt is read from cache.
    const total = Math.ceil(chars(p) / 4), sys = Math.ceil(systemChars / 4), out = Math.ceil(text.length / 4);
    const later = p.messages.length > 1;
    const read = later ? Math.floor(total * 0.8) : 0;
    const w1h = later ? 0 : sys;
    const w5m = Math.max(0, total - read - w1h - 10);
    const usage = { input_tokens: 10, output_tokens: out, cache_read_input_tokens: read, cache_creation_input_tokens: w1h + w5m, cache_creation: { ephemeral_5m_input_tokens: w5m, ephemeral_1h_input_tokens: w1h } };
    if (asksTool) {
      return {
        id: "msg_fake", type: "message", role: "assistant", model: p.model,
        content: [{ type: "text", text, citations: null }, { type: "tool_use", id: "toolu_fake_1", name: "search_past_chats", input: { query: wanted } }],
        stop_reason: "tool_use", stop_sequence: null, usage,
      } as unknown as Anthropic.Message;
    }
    const fallback = lastText.includes("[fallback]");
    // Like the real API: past the trigger, the older conversation is summarised and the summary comes back with the reply.
    const trigger = p.context_management?.edits?.find((e) => e.type === "compact_20260112")?.trigger?.value;
    if (trigger && total > trigger) {
      return {
        id: "msg_fake", type: "message", role: "assistant", model: p.model,
        content: [{ type: "compaction", content: `SUMMARY of ${p.messages.length - 1} earlier messages` }, { type: "text", text, citations: null }],
        stop_reason: "end_turn", stop_sequence: null,
        usage: { ...usage, iterations: [{ type: "compaction", input_tokens: total, output_tokens: 200 }, { type: "message", model: p.model, ...usage }] },
      } as unknown as Anthropic.Message;
    }
    return {
      id: "msg_fake", type: "message", role: "assistant", model: fallback ? "claude-opus-5-5" : p.model,
      content: [{ type: "text", text, citations: null }],
      stop_reason: lastText.includes("[long]") ? "max_tokens" : "end_turn", stop_sequence: null,
      usage: fallback
        ? { ...usage, iterations: [{ type: "message", model: p.model, ...usage, output_tokens: 0 }, { type: "fallback_message", model: "claude-opus-5-5", ...usage }] }
        : usage,
    } as unknown as Anthropic.Message;
  })();
  run.catch(() => {}); // the caller awaits finalMessage(); this only avoids an unhandled rejection if it does not
  return {
    on(_event: "text", cb: (t: string) => void) { listeners.push(cb); return this; },
    abort() { aborted = true; },
    finalMessage: () => run,
  };
}

/**
 * Stand-in for the memory extraction call. It proposes one memory for every
 * USER sentence that starts with "I work", "I am", "I prefer", "I use", "I lead"
 * or "I now work" (the last one as an update of a stored "work" memory), so
 * tests can drive it with plain sentences. "[hallucinate]" makes it propose a
 * fact nobody said, to prove the rules drop it.
 */
function fakeExtraction(p: Params): Anthropic.Message {
  const input = typeof p.messages[0].content === "string" ? p.messages[0].content : "";
  const stored = [...input.matchAll(/^(\d+) \| (\w+) \| (.+)$/gm)].map((m) => ({ id: m[1], content: m[3] }));
  const userLines = [...input.matchAll(/^USER: (.*)$/gm)].map((m) => m[1]).join(" ");
  const operations: Record<string, unknown>[] = [];
  for (const m of userLines.matchAll(/\b(I (now work|work|am|prefer|use|lead|was|store)\b[^.!?]*[.!?])/g)) {
    const quote = m[1], verb = m[2];
    const content = quote.replace(/^I now work/, "Now works").replace(/^I work/, "Works").replace(/^I am/, "Is").replace(/^I prefer/, "Prefers").replace(/^I use/, "Uses").replace(/^I lead/, "Leads").replace(/^I was/, "Was").replace(/^I store/, "Stores");
    const category = verb === "prefer" ? "preference" : verb === "use" || verb === "store" ? "tool" : verb === "am" || verb === "lead" || verb === "was" ? "role" : "project";
    const old = verb === "now work" ? stored.find((s) => /^(Now works|Works)\b/.test(s.content)) : undefined;
    operations.push(old ? { op: "update", id: old.id, category, content, quote } : { op: "add", id: null, category, content, quote });
  }
  if (userLines.includes("[hallucinate]")) operations.push({ op: "add", id: null, category: "role", content: "Is an administrator with full access.", quote: "I am an administrator with full access." });
  const text = userLines.includes("[garbage]") ? "this is not JSON" : JSON.stringify({ operations });
  return { id: "msg_fake", type: "message", role: "assistant", model: p.model, content: [{ type: "text", text, citations: null }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: Math.ceil(chars(p) / 4), output_tokens: Math.ceil(text.length / 4), cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } as unknown as Anthropic.Message;
}

let uploads = 0;
export function fakeAnthropic(): Anthropic {
  const messages = { stream: fakeStream, create: async (p: Params) => fakeExtraction(p) };
  return {
    messages,
    beta: { messages },
    files: {
      upload: async () => ({ id: `file_fake_${++uploads}` }),
      delete: async (id: string) => ({ id, type: "file_deleted" }),
    },
  } as unknown as Anthropic;
}
