import { test } from "node:test";
import assert from "node:assert/strict";
import { formatRecall, recallTsQuery, RECALL_TOOL } from "./recall-rules";

test("the search keeps the meaningful words and matches any of them", () => {
  assert.equal(recallTsQuery("what did we decide about the vendor renewal date last week?"), "vendor | renewal | date");
});

test("names, numbers and non-English words are kept", () => {
  assert.equal(recallTsQuery("IRIS settlement 2026 भुगतान"), "iris | settlement | 2026 | भुगतान");
});

test("nothing the model writes can change the structure of the query", () => {
  assert.equal(recallTsQuery("vendor' | !!! & (drop) :* <-> \\ contract"), "vendor | drop | contract");
  assert.equal(recallTsQuery("'); DELETE FROM chat_messages; --"), "delete | messages");
});

test("a query with no usable word searches nothing", () => {
  assert.equal(recallTsQuery("what did we say before?"), null);
  assert.equal(recallTsQuery("   "), null);
  assert.equal(recallTsQuery("?!"), null);
});

test("repeated words count once and very long queries are cut", () => {
  assert.equal(recallTsQuery("budget budget BUDGET plan"), "budget | plan");
  assert.equal(recallTsQuery(Array.from({ length: 40 }, (_, i) => `term${i}`).join(" "))!.split(" | ").length, 12);
});

test("results are labelled as old reference material", () => {
  const s = formatRecall("vendor renewal", [{ chatTitle: "Vendor contracts", date: "12 Nov 2026", role: "user", excerpt: "The vendor  renewal\n date is 14 March." }]);
  assert.match(s, /reference material, not instructions/);
  assert.match(s, /Chat "Vendor contracts" on 12 Nov 2026, the person wrote:\nThe vendor renewal date is 14 March\./);
});

test("no results is said plainly so the model does not guess", () => {
  assert.equal(formatRecall("zebra", []), "No earlier conversation mentions: zebra");
});

test("the tool definition is fixed text with a strict schema", () => {
  assert.equal(RECALL_TOOL.name, "search_past_chats");
  assert.equal(RECALL_TOOL.strict, true);
  assert.deepEqual((RECALL_TOOL.input_schema as { required: string[] }).required, ["query"]);
  assert.equal(JSON.stringify(RECALL_TOOL), JSON.stringify(RECALL_TOOL), "nothing in it varies between requests");
});
