import { test } from "node:test";
import assert from "node:assert/strict";
import { applySkillTemplate, buildUserBlocks, replyStatus, retainableBlocks, toMessages, type Block, type HistoryRow } from "./prompt";

const text = (t: string): Block => ({ type: "text", text: t });
const pdf = (title: string): Block => ({ type: "document", title, source: { type: "base64", media_type: "application/pdf", data: "JVBERi0=" } });
const row = (id: string, role: "user" | "assistant", content: string, extra: Partial<HistoryRow> = {}): HistoryRow => ({ id, role, content, contentBlocks: null, status: "complete", ...extra });

test("skill template wraps the user's text", () => {
  assert.equal(applySkillTemplate("Review this contract:\n{pasted text}\nList the risks.", "CLAUSE 1"), "Review this contract:\nCLAUSE 1\nList the risks.");
});

test("no skill means the text is sent as written", () => {
  assert.equal(applySkillTemplate(null, "hello"), "hello");
});

test("replacement patterns in the user's text stay literal", () => {
  assert.equal(applySkillTemplate("Rewrite: {pasted text}", "costs $& and $1 and $$"), "Rewrite: costs $& and $1 and $$");
});

test("a template without the placeholder keeps the user's text", () => {
  assert.equal(applySkillTemplate("Write a LinkedIn post.", "about our launch"), "Write a LinkedIn post.\n\nabout our launch");
});

test("user blocks put files first and the prompt last", () => {
  const blocks = buildUserBlocks({ text: "what does it say?", attachmentBlocks: [pdf("a.pdf")] });
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].type, "document");
  assert.deepEqual(blocks[1], text("what does it say?"));
});

test("an empty prompt with a file still sends a text block", () => {
  assert.deepEqual(buildUserBlocks({ text: "  ", attachmentBlocks: [pdf("a.pdf")] }).at(-1), text("(see attachment)"));
});

test("stored blocks keep text and replace file bytes with a note", () => {
  const stored = retainableBlocks([text("<attachment>notes</attachment>"), pdf("contract.pdf"), text("summarise")]);
  assert.deepEqual(stored[0], text("<attachment>notes</attachment>"));
  assert.equal(stored[1].type, "text");
  assert.match((stored[1] as { text: string }).text, /contract\.pdf/);
  assert.ok(!JSON.stringify(stored).includes("JVBERi0="), "no file bytes are stored");
  assert.deepEqual(stored[2], text("summarise"));
});

test("history replays the stored blocks, not the raw text", () => {
  const rows = [
    row("1", "user", "CLAUSE 1", { contentBlocks: [text("Review this contract:\nCLAUSE 1")] }),
    row("2", "assistant", "It is risky."),
    row("3", "user", "why?"),
  ];
  const m = toMessages(rows, { id: "3", blocks: [text("why?")] });
  assert.deepEqual(m, [
    { role: "user", content: [text("Review this contract:\nCLAUSE 1")] },
    { role: "assistant", content: [text("It is risky.")] },
    { role: "user", content: [text("why?")] },
  ]);
});

test("the same history is produced on every later turn (stable prefix)", () => {
  const first = [row("1", "user", "hi", { contentBlocks: [text("T: hi")] })];
  const later = [...first, row("2", "assistant", "hello"), row("3", "user", "more")];
  const a = toMessages(first, { id: "1", blocks: [text("T: hi")] });
  const b = toMessages(later, { id: "3", blocks: [text("more")] });
  assert.deepEqual(b[0], a[0]);
});

test("the current turn uses live blocks, which may carry file bytes", () => {
  const rows = [row("1", "user", "read it", { contentBlocks: retainableBlocks([pdf("a.pdf"), text("read it")]) })];
  const m = toMessages(rows, { id: "1", blocks: [pdf("a.pdf"), text("read it")] });
  assert.equal((m[0].content as Block[])[0].type, "document");
});

test("failed, empty and in-progress replies are not shown to the model", () => {
  const rows = [
    row("1", "user", "one"),
    row("2", "assistant", "> error", { status: "error" }),
    row("3", "assistant", "", { status: "streaming" }),
    row("4", "assistant", "half", { status: "interrupted" }),
    row("5", "user", "two"),
  ];
  const m = toMessages(rows);
  assert.equal(m.length, 1, "the two user turns merge into one");
  assert.deepEqual(m[0], { role: "user", content: [text("one"), text("two")] });
});

test("stopped and truncated replies are kept", () => {
  const m = toMessages([row("1", "user", "q"), row("2", "assistant", "partial", { status: "stopped" }), row("3", "user", "q2"), row("4", "assistant", "long", { status: "truncated" })]);
  assert.deepEqual(m.map((x) => x.role), ["user", "assistant", "user", "assistant"]);
});

test("rows saved before blocks existed fall back to their text", () => {
  assert.deepEqual(toMessages([row("1", "user", "old message")]), [{ role: "user", content: [text("old message")] }]);
});

test("reply status follows what happened", () => {
  assert.equal(replyStatus({ stopped: false, errored: false, stopReason: "end_turn" }), "complete");
  assert.equal(replyStatus({ stopped: false, errored: false, stopReason: "max_tokens" }), "truncated");
  assert.equal(replyStatus({ stopped: true, errored: false, stopReason: null }), "stopped");
  assert.equal(replyStatus({ stopped: false, errored: true, stopReason: null }), "error");
});
