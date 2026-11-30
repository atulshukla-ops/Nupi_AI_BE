import { test } from "node:test";
import assert from "node:assert/strict";
import { costUsd, estimatedUsage, promptTokens, usageFromApi, type Prices, type TokenUsage } from "./pricing";
import { MODEL_CACHE_PRICES, MODELS } from "../../shared/user-types";

const prices = (id: keyof typeof MODELS): Prices => ({ input: MODELS[id].inPer1M, output: MODELS[id].outPer1M, ...MODEL_CACHE_PRICES[id] });
const sonnet = prices("claude-sonnet-5-5");
const haiku = prices("claude-haiku-5-5");
const none: TokenUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} !== ${b}`);

test("uncached request: input and output only", () => {
  near(costUsd({ ...none, input: 13_500, output: 1_000 }, sonnet), 0.037);
});

test("each input class has its own price", () => {
  near(costUsd({ ...none, input: 1_000_000 }, sonnet), 2);
  near(costUsd({ ...none, cacheWrite5m: 1_000_000 }, sonnet), 2.5);
  near(costUsd({ ...none, cacheWrite1h: 1_000_000 }, sonnet), 4);
  near(costUsd({ ...none, cacheRead: 1_000_000 }, sonnet), 0.1);
  near(costUsd({ ...none, output: 1_000_000 }, sonnet), 10);
});

test("a cached turn costs what the plan says", () => {
  // 13,000 tokens read from cache, 1,500 written, 1,000 out on Sonnet 5.5
  near(costUsd({ input: 0, cacheRead: 13_000, cacheWrite5m: 1_500, cacheWrite1h: 0, output: 1_000 }, sonnet), 0.0013 + 0.00375 + 0.01);
});

test("cache reads are not billed at the input price", () => {
  const cached = costUsd({ ...none, cacheRead: 50_000 }, sonnet);
  const uncached = costUsd({ ...none, input: 50_000 }, sonnet);
  near(cached, 0.005);
  near(uncached, 0.1);
});

test("Haiku charges five times more once the prompt passes 100,000 tokens", () => {
  near(costUsd({ ...none, input: 100_000, output: 1_000 }, haiku), 0.01 + 0.0005);
  near(costUsd({ ...none, input: 100_001, output: 1_000 }, haiku), (100_001 * 0.5 + 1_000 * 2.5) / 1_000_000);
});

test("the price step counts cached tokens as part of the prompt", () => {
  const u: TokenUsage = { input: 1_000, cacheRead: 99_500, cacheWrite5m: 0, cacheWrite1h: 0, output: 0 };
  assert.equal(promptTokens(u), 100_500);
  near(costUsd(u, haiku), (1_000 * 0.5 + 99_500 * 0.05) / 1_000_000);
});

test("models without a price step ignore prompt size", () => {
  near(costUsd({ ...none, input: 500_000 }, sonnet), 1);
});

test("usage is read from the API response with the cache breakdown", () => {
  assert.deepEqual(
    usageFromApi({ input_tokens: 12, output_tokens: 300, cache_read_input_tokens: 9_000, cache_creation_input_tokens: 2_500, cache_creation: { ephemeral_5m_input_tokens: 500, ephemeral_1h_input_tokens: 2_000 } }),
    { input: 12, output: 300, cacheRead: 9_000, cacheWrite5m: 500, cacheWrite1h: 2_000 },
  );
});

test("usage without cache fields is plain input and output", () => {
  assert.deepEqual(usageFromApi({ input_tokens: 40, output_tokens: 7 }), { input: 40, output: 7, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 });
});

test("cache writes with no breakdown are never undercharged", () => {
  assert.deepEqual(usageFromApi({ input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 800, cache_creation: null }), { input: 1, output: 1, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 800 });
});

test("an estimate is priced uncached", () => {
  assert.deepEqual(estimatedUsage(4_000, 401), { input: 1_000, output: 101, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 });
});

test("list prices match Anthropic's pricing page (checked 30 Nov 2026)", () => {
  assert.deepEqual(prices("claude-fable-5-1"), { input: 10, output: 50, cacheRead: 0.25, cacheWrite5m: 12.5, cacheWrite1h: 20, longPromptThreshold: null, longPromptMultiplier: 1 });
  assert.deepEqual(prices("claude-opus-5-5"), { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5, cacheWrite1h: 8, longPromptThreshold: null, longPromptMultiplier: 1 });
  assert.deepEqual(sonnet, { input: 2, output: 10, cacheRead: 0.1, cacheWrite5m: 2.5, cacheWrite1h: 4, longPromptThreshold: null, longPromptMultiplier: 1 });
  assert.deepEqual(haiku, { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite5m: 0.125, cacheWrite1h: 0.2, longPromptThreshold: 100_000, longPromptMultiplier: 5 });
});
