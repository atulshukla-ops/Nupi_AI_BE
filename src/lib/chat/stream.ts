"use client";
/**
 * Live streaming engine: sends the turn to /api/chat and writes the reply into
 * the store token by token. The server stores the conversation, checks caps
 * and logs usage; this file only moves bytes and keeps the UI in sync.
 * Lives outside React so navigating between chats does not interrupt a reply.
 */
import { create } from "zustand";
import type { Attachment, ModelId, UserType } from "../types";
import { useStore } from "../store";
import { docxToText, getFile, IMAGE_TYPES, isDocx, isTextLike, toBase64 } from "./files";

interface StreamState { activeMessageId: string | null; activeChatId: string | null }
export const useStream = create<StreamState>(() => ({ activeMessageId: null, activeChatId: null }));

let controller: AbortController | null = null;

type Block =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } }
  | { type: "document"; source: { type: "base64"; media_type: "application/pdf"; data: string }; title?: string };

/** Attachment bytes live in the browser for now; turn them into blocks the model can read. */
async function attachmentBlocks(attachments: Attachment[] | undefined): Promise<Block[]> {
  const blocks: Block[] = [];
  const missing: string[] = [];
  for (const a of attachments ?? []) {
    const file = await getFile(a.id);
    if (!file) { missing.push(a.name); continue; }
    if (IMAGE_TYPES.has(file.type)) blocks.push({ type: "image", source: { type: "base64", media_type: file.type, data: await toBase64(file) } });
    else if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) blocks.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: await toBase64(file) }, title: file.name });
    else if (isDocx(file.type, file.name)) {
      try { blocks.push({ type: "text", text: `<attachment name="${file.name}" format="docx-as-text">\n${await docxToText(file)}\n</attachment>` }); }
      catch { missing.push(`${a.name} (could not read Word file)`); }
    } else if (isTextLike(file.type, file.name)) blocks.push({ type: "text", text: `<attachment name="${file.name}">\n${await file.text()}\n</attachment>` });
    else missing.push(`${a.name} (unsupported type)`);
  }
  if (missing.length) blocks.push({ type: "text", text: `SYSTEM NOTE: the following attachment(s) could NOT be delivered to you: ${missing.join(", ")}. You have not seen their contents. Say so plainly and ask the user to re-attach. Do not describe, summarise or guess what they contain.` });
  return blocks;
}

interface StartArgs { chatId: string; userId: string; messageId: string; type: UserType; model: ModelId; prompt: string; skillName?: string; attachments?: Attachment[] }

export function startStream(a: StartArgs) {
  stopStream(false);
  controller = new AbortController();
  useStream.setState({ activeMessageId: a.messageId, activeChatId: a.chatId });
  void run(a, controller.signal);
}

async function run(a: StartArgs, signal: AbortSignal) {
  let acc = "";
  let localId = a.messageId;
  let error: string | null = null;
  let errorCode: string | undefined;
  let usage: { input: number; output: number; costUsd: number } | null = null;
  const st = () => useStore.getState();

  try {
    const attachments = await attachmentBlocks(a.attachments);
    if (signal.aborted) return;
    const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chatId: a.chatId, model: a.model, prompt: a.prompt, attachments }), signal });
    if (!res.ok || !res.body) {
      const j = (await res.json().catch(() => null)) as { message?: string; code?: string } | null;
      errorCode = j?.code;
      throw new Error(j?.message ?? `Request failed (${res.status})`);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let raf = 0;
    const flush = () => { raf = 0; st().updateMessage(localId, { content: acc, streaming: true }); };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const lineStr = buf.slice(0, nl); buf = buf.slice(nl + 1);
        if (!lineStr.trim()) continue;
        const ev = JSON.parse(lineStr) as { t: string; text?: string; messageId?: string; message?: string; usage?: { input: number; output: number; costUsd: number } };
        if (ev.t === "start" && ev.messageId) { st().replaceMessageId(localId, ev.messageId); localId = ev.messageId; useStream.setState({ activeMessageId: localId }); }
        else if (ev.t === "text") { acc += ev.text ?? ""; if (!raf) raf = requestAnimationFrame(flush); }
        else if (ev.t === "done" && ev.usage) usage = ev.usage;
        else if (ev.t === "error") error = ev.message ?? "Something went wrong.";
      }
    }
    if (raf) cancelAnimationFrame(raf);
  } catch (e) {
    if (signal.aborted) return;
    error = e instanceof Error ? e.message : "Something went wrong.";
  }
  if (signal.aborted) return;

  const s = st();
  if (error && !acc) s.updateMessage(localId, { content: `> ⚠️ ${error}`, streaming: false, stopped: true });
  else s.updateMessage(localId, { content: error ? `${acc}\n\n> ⚠️ ${error}` : acc, streaming: false });
  if (usage) s.recordUsageTokens(a.type, a.model, usage.input, usage.output, a.userId, usage.costUsd);
  if (errorCode === "paused" || errorCode === "user-credit" || errorCode === "team-budget" || errorCode === "company-credit") {
    // Refresh so the credit banner and guards reflect the server's view.
    void s.loadSession();
  }
  s.touchChat(a.chatId);
  useStream.setState({ activeMessageId: null, activeChatId: null });
  controller = null;
}

/** Stop the current reply. The server keeps the partial text and logs its estimated cost. */
export function stopStream(markStopped = true) {
  const { activeMessageId } = useStream.getState();
  if (controller) controller.abort();
  controller = null;
  if (activeMessageId && markStopped) {
    const st = useStore.getState();
    const m = st.messages.find((x) => x.id === activeMessageId);
    st.updateMessage(activeMessageId, { streaming: false, stopped: true });
    const me = st.users.find((u) => u.id === st.sessionUserId);
    if (m && me && m.content) st.recordUsage(me.type, m.model ?? "claude-sonnet-5-5", "", m.content, me.id);
  }
  useStream.setState({ activeMessageId: null, activeChatId: null });
}
