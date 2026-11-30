/**
 * Pure prompt-building rules for a chat turn. No database and no network here,
 * so every rule can be unit tested (see prompt.test.ts).
 *
 * The server, never the browser, decides what the model sees:
 *   - the skill template comes from the database and is applied here
 *   - the blocks built for a turn are stored and replayed unchanged on later turns
 *   - a file is stored as a small reference and turned into model input on
 *     every request, so it stays in the conversation and a deleted file
 *     really disappears from it
 */
import type Anthropic from "@anthropic-ai/sdk";

export type Block = Anthropic.ContentBlockParam;
export type TextBlock = Anthropic.TextBlockParam;
/** Our own stored form of an attached file: the id of its chat_attachments row. */
export interface FileRef { type: "file_ref"; id: string }
export type StoredBlock = Block | FileRef;

export const PLACEHOLDER = "{pasted text}";
export const FILE_REMOVED_NOTE = "[A file was attached to this message and has since been deleted by the user. Its contents are not available.]";

/** Wraps the user's text in a skill template. A template without the placeholder gets the text appended. */
export function applySkillTemplate(template: string | null | undefined, text: string): string {
  if (!template) return text;
  // A function replacer keeps "$&", "$1" and similar in the user's text literal.
  if (template.includes(PLACEHOLDER)) return template.replace(PLACEHOLDER, () => text);
  return text ? `${template}\n\n${text}` : template;
}

/** The stored blocks of a new user turn: file references first, then the prompt text. */
export function buildUserBlocks(a: { text: string; template?: string | null; fileIds?: string[] }): StoredBlock[] {
  const prompt = applySkillTemplate(a.template, a.text).trim();
  return [...(a.fileIds ?? []).map((id): FileRef => ({ type: "file_ref", id })), { type: "text", text: prompt || "(see attachment)" }];
}

export interface HistoryRow {
  id: string;
  role: "user" | "assistant";
  content: string;
  contentBlocks: StoredBlock[] | null;
  status: string;
  skillId?: string | null;
}

/** Every file referenced anywhere in the conversation. */
export function fileRefIds(rows: HistoryRow[]): string[] {
  const ids = new Set<string>();
  for (const r of rows) for (const b of r.contentBlocks ?? []) if (b.type === "file_ref") ids.add(b.id);
  return [...ids];
}

/** Statuses whose text is a real (possibly partial) reply and may be shown to the model again. */
const REPLAYABLE = new Set(["complete", "stopped", "truncated"]);

/**
 * Stored rows -> the `messages` array. `files` maps a file reference to its
 * model input; a reference with no entry (the file was deleted) becomes a note.
 * The same rows and files always produce the same output, which is what keeps
 * the start of the request cached from one turn to the next.
 */
export function toMessages(rows: HistoryRow[], files: ReadonlyMap<string, Block> = new Map()): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  for (const r of rows) {
    let blocks: Block[];
    if (r.role === "assistant") {
      if (!REPLAYABLE.has(r.status) || !r.content.trim()) continue;
      blocks = [{ type: "text", text: r.content }];
    } else if (r.contentBlocks?.length) {
      blocks = r.contentBlocks.map((b): Block => (b.type === "file_ref" ? files.get(b.id) ?? { type: "text", text: FILE_REMOVED_NOTE } : b));
    } else blocks = [{ type: "text", text: r.content || "(empty)" }];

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
