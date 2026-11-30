import { test } from "node:test";
import assert from "node:assert/strict";
import { attemptsFromApi, priceAttempts, type Prices, type TokenUsage } from "./pricing";

const flat = (input: number, output: number): Prices => ({ input, output, cacheRead: input * 0.1, cacheWrite5m: input * 1.25, cacheWrite1h: input * 2, longPromptThreshold: null, longPromptMultiplier: 1 });
const table: Record<string, Prices> = { "claude-fable-5-1": flat(10, 50), "claude-opus-5-5": flat(4, 20) };
const priceOf = (m: string) => table[m];
const use = (input: number, output: number): TokenUsage => ({ input, output, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 });
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !== ${b}`);

test("a normal reply is one attempt, priced at its own model", () => {
  const r = priceAttempts([{ model: "claude-opus-5-5", usage: use(1_000, 500) }], priceOf, table["claude-opus-5-5"]);
  near(r.costUsd, (1_000 * 4 + 500 * 20) / 1e6);
  assert.deepEqual(r.unpriced, []);
});

test("a fallback reply is billed at the fallback model's prices, not the requested model's", () => {
  // Fable was requested and declined after reading the prompt; Opus answered.
  const attempts = [{ model: "claude-fable-5-1", usage: use(2_000, 0) }, { model: "claude-opus-5-5", usage: use(2_000, 800) }];
  const r = priceAttempts(attempts, priceOf, table["claude-fable-5-1"]);
  near(r.costUsd, (2_000 * 10) / 1e6 + (2_000 * 4 + 800 * 20) / 1e6);
  // What the old code charged: everything at the requested model's price.
  const old = (4_000 * 10 + 800 * 50) / 1e6;
  assert.ok(r.costUsd < old);
  assert.deepEqual(r.usage, use(4_000, 800));
});

test("a model with no price row is billed like the requested model and reported", () => {
  const r = priceAttempts([{ model: "claude-opus-4-8", usage: use(1_000, 100) }], priceOf, table["claude-fable-5-1"]);
  near(r.costUsd, (1_000 * 10 + 100 * 50) / 1e6);
  assert.deepEqual(r.unpriced, ["claude-opus-4-8"]);
});

test("attempts come from usage.iterations when the API reports them", () => {
  const a = attemptsFromApi({
    model: "claude-opus-5-5",
    usage: {
      input_tokens: 2_000, output_tokens: 800,
      iterations: [
        { type: "message", model: "claude-fable-5-1", input_tokens: 2_000, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null },
        { type: "fallback_message", model: "claude-opus-5-5", input_tokens: 2_000, output_tokens: 800, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: null },
      ],
    },
  });
  assert.deepEqual(a.map((x) => x.model), ["claude-fable-5-1", "claude-opus-5-5"]);
  assert.equal(a[1].usage.output, 800);
});

test("without iterations the top-level usage is the single attempt", () => {
  assert.deepEqual(attemptsFromApi({ model: "claude-sonnet-5-5", usage: { input_tokens: 10, output_tokens: 5 } }), [{ model: "claude-sonnet-5-5", usage: use(10, 5) }]);
  assert.deepEqual(attemptsFromApi({ model: "claude-sonnet-5-5", usage: { input_tokens: 10, output_tokens: 5, iterations: null } }), [{ model: "claude-sonnet-5-5", usage: use(10, 5) }]);
});
