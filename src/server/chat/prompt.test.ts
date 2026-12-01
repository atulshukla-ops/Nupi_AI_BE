import { test } from "node:test";
import assert from "node:assert/strict";
import { applySkillTemplate, applySkillTemplates, buildUserBlocks, fileRefIds, FILE_REMOVED_NOTE, replyStatus, toMessages, type Block, type HistoryRow, type StoredBlock } from "./prompt";

const text = (t: string): Block => ({ type: "text", text: t });
const ref = (id: string): StoredBlock => ({ type: "file_ref", id });
const pdf = (fileId: string, title: string): Block => ({ type: "document", title, source: { type: "file", file_id: fileId } });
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

test("several skills are given once each, with the text once at the end", () => {
  const one = [{ name: "Review", template: "Review this contract:\n{pasted text}\nList the risks." }];
  assert.equal(applySkillTemplates(one, "CLAUSE 1"), applySkillTemplate(one[0].template, "CLAUSE 1"), "one skill reads exactly as before");
  assert.equal(applySkillTemplates([], "hello"), "hello");
  const out = applySkillTemplates([...one, { name: "Plain words", template: "Rewrite in plain English." }], "CLAUSE 1 costs $& and $1");
  assert.match(out, /^Apply these 2 skills together/);
  assert.ok(out.indexOf("--- Skill 1: Review ---") < out.indexOf("--- Skill 2: Plain words ---"), "in the order picked");
  assert.ok(out.includes("Review this contract:\n[the text given at the end]\nList the risks."), "each template points to the text instead of repeating it");
  assert.ok(out.endsWith("--- The text ---\nCLAUSE 1 costs $& and $1"), "the person's text is kept as typed");
  assert.equal(out.split("CLAUSE 1").length, 2, "and appears once");
  assert.deepEqual(buildUserBlocks({ text: "CLAUSE 1", skills: one }).at(-1), text(applySkillTemplate(one[0].template, "CLAUSE 1")));
});

test("user blocks put file references first and the prompt last", () => {
  assert.deepEqual(buildUserBlocks({ text: "what does it say?", fileIds: ["1001", "1002"] }), [ref("1001"), ref("1002"), text("what does it say?")]);
});

test("an empty prompt with a file still sends a text block", () => {
  assert.deepEqual(buildUserBlocks({ text: "  ", fileIds: ["1001"] }).at(-1), text("(see attachment)"));
});

test("stored blocks hold a reference, never file content", () => {
  const stored = JSON.stringify(buildUserBlocks({ text: "summarise", fileIds: ["1001"] }));
  assert.equal(stored, '[{"type":"file_ref","id":"1001"},{"type":"text","text":"summarise"}]');
});

test("history replays the stored blocks, not the raw text", () => {
  const rows = [
    row("1", "user", "CLAUSE 1", { contentBlocks: [text("Review this contract:\nCLAUSE 1")] }),
    row("2", "assistant", "It is risky."),
    row("3", "user", "why?", { contentBlocks: [text("why?")] }),
  ];
  assert.deepEqual(toMessages(rows), [
    { role: "user", content: [text("Review this contract:\nCLAUSE 1")] },
    { role: "assistant", content: [text("It is risky.")] },
    { role: "user", content: [text("why?")] },
  ]);
});

test("a file stays in the conversation on every later turn", () => {
  const files = new Map([["1001", pdf("file_abc", "contract.pdf")]]);
  const turn1 = [row("1", "user", "read it", { contentBlocks: [ref("1001"), text("read it")] })];
  const turn5 = [...turn1, row("2", "assistant", "done"), row("3", "user", "and clause 4?", { contentBlocks: [text("and clause 4?")] })];
  const first = toMessages(turn1, files), later = toMessages(turn5, files);
  assert.deepEqual((first[0].content as Block[])[0], pdf("file_abc", "contract.pdf"));
  assert.deepEqual(later[0], first[0], "the first turn is byte-identical later (stable cached prefix)");
});

test("a deleted file becomes a note instead of breaking the chat", () => {
  const rows = [row("1", "user", "read it", { contentBlocks: [ref("1001"), text("read it")] })];
  assert.deepEqual(toMessages(rows, new Map())[0].content, [text(FILE_REMOVED_NOTE), text("read it")]);
});

test("all file references in a conversation are collected once", () => {
  const rows = [
    row("1", "user", "a", { contentBlocks: [ref("1001"), ref("1002"), text("a")] }),
    row("2", "assistant", "ok"),
    row("3", "user", "b", { contentBlocks: [ref("1001"), text("b")] }),
  ];
  assert.deepEqual(fileRefIds(rows), ["1001", "1002"]);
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

test("a summary replaces everything before it and is sent back unchanged", () => {
  const summary = { type: "compaction" as const, content: "SUMMARY of 4 earlier messages" };
  const rows = [
    row("1", "user", "long ago"), row("2", "assistant", "old reply"),
    row("3", "user", "the question that crossed the limit"),
    row("4", "assistant", "reply with summary", { contentBlocks: [summary, text("reply with summary")] }),
    row("5", "user", "next question"),
  ];
  const m = toMessages(rows);
  assert.equal(m.length, 2, "everything before the summary is left out");
  assert.deepEqual(m[0], { role: "assistant", content: [summary, text("reply with summary")] });
  assert.deepEqual(m[1], { role: "user", content: [text("next question")] });
});

test("the latest summary wins, and a summary in a failed reply is ignored", () => {
  const s1 = { type: "compaction" as const, content: "first" }, s2 = { type: "compaction" as const, content: "second" };
  const rows = [
    row("1", "user", "a"), row("2", "assistant", "r1", { contentBlocks: [s1, text("r1")] }),
    row("3", "user", "b"), row("4", "assistant", "r2", { contentBlocks: [s2, text("r2")] }),
    row("5", "user", "c"), row("6", "assistant", "broken", { status: "error", contentBlocks: [{ type: "compaction", content: "bad" }, text("broken")] }),
    row("7", "user", "d"),
  ];
  const m = toMessages(rows);
  assert.deepEqual((m[0].content as unknown[])[0], s2);
  assert.deepEqual(m.map((x) => x.role), ["assistant", "user"], "the two trailing user turns merge; the failed reply is skipped");
});
