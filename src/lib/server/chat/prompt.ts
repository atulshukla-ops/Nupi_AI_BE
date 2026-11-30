/**
 * Pure prompt-building rules for a chat turn. No database and no network here,
 * so every rule can be unit tested (see prompt.test.ts).
 *
 * The server, never the browser, decides what the model sees:
 *   - the skill template comes from the database and is applied here
 *   - the blocks sent for a turn are stored and replayed unchanged on later turns
 */
import type Anthropic from "@anthropic-ai/sdk";

export type Block = Anthropic.ContentBlockParam;
export type TextBlock = Anthropic.TextBlockParam;

export const PLACEHOLDER = "{pasted text}";

/** Wraps the user's text in a skill template. A template without the placeholder gets the text appended. */
export function applySkillTemplate(template: string | null | undefined, text: string): string {
  if (!template) return text;
  // A function replacer keeps "$&", "$1" and similar in the user's text literal.
  if (template.includes(PLACEHOLDER)) return template.replace(PLACEHOLDER, () => text);
  return text ? `${template}\n\n${text}` : template;
}

/** The blocks sent to the model for a new user turn: attachments first, then the prompt text. */
export function buildUserBlocks(a: { text: string; template?: string | null; attachmentBlocks?: Block[] }): Block[] {
  const prompt = applySkillTemplate(a.template, a.text).trim();
  return [...(a.attachmentBlocks ?? []), { type: "text", text: prompt || "(see attachment)" }];
}

const MAX_RETAINED_TEXT = 200_000;

/**
 * What is kept in the database for replay on later turns.
 * Text blocks are kept. File bytes (images, PDFs) are not stored until object
 * storage exists (Phase 3), so each is replaced by a short note that tells the
 * model the file is no longer attached instead of silently dropping it.
 */
export function retainableBlocks(blocks: Block[]): Block[] {
  let budget = MAX_RETAINED_TEXT;
  return blocks.map((b): Block => {
    if (b.type === "text") {
      if (b.text.length <= budget) { budget -= b.text.length; return { type: "text", text: b.text }; }
      const kept = b.text.slice(0, budget); budget = 0;
      return { type: "text", text: `${kept}\n[attachment text shortened in the saved conversation]` };
    }
    const title = b.type === "document" && typeof b.title === "string" ? b.title : b.type === "image" ? "image" : "file";
    return { type: "text", text: `[An attached ${b.type === "image" ? "image" : "file"} (${title}) was part of this message. Its contents are no longer attached; ask the user to attach it again if you need it.]` };
  });
}

export interface HistoryRow {
  id: string;
  role: "user" | "assistant";
  content: string;
  contentBlocks: Block[] | null;
  status: string;
  skillId?: string | null;
}

/** Statuses whose text is a real (possibly partial) reply and may be shown to the model again. */
const REPLAYABLE = new Set(["complete", "stopped", "truncated"]);

/**
 * Stored rows -> the `messages` array. `current` (if given) is the row answered
 * now; its blocks are replaced by `currentBlocks`, which may carry file bytes
 * that are not stored.
 */
export function toMessages(rows: HistoryRow[], current?: { id: string; blocks: Block[] }): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  for (const r of rows) {
    let blocks: Block[];
    if (current && r.id === current.id) blocks = current.blocks;
    else if (r.role === "assistant") {
      if (!REPLAYABLE.has(r.status) || !r.content.trim()) continue;
      blocks = [{ type: "text", text: r.content }];
    } else blocks = r.contentBlocks?.length ? r.contentBlocks : [{ type: "text", text: r.content || "(empty)" }];

    // Two turns in a row from the same side (a failed reply in between) become one turn.
    const prev = out[out.length - 1];
    if (prev && prev.role === r.role) prev.content = [...(prev.content as Block[]), ...blocks];
    else out.push({ role: r.role, content: [...blocks] });
  }
  return out;
}

/** Maps the model's stop_reason (or a local outcome) to the stored message status. */
export function replyStatus(a: { stopped: boolean; errored: boolean; stopReason: string | null }): "complete" | "stopped" | "truncated" | "error" {
  if (a.stopped) return "stopped";
  if (a.errored) return "error";
  if (a.stopReason === "max_tokens") return "truncated";
  return "complete";
}
