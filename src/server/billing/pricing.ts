/**
 * Turns the token counts the model reports into money. Pure: no database, no
 * network (see pricing.test.ts).
 *
 * Input is billed in four classes at four prices:
 *   uncached input · cache write (5-minute) · cache write (1-hour) · cache read
 * Output (which includes thinking tokens) is the fifth. Pricing all input at
 * the plain input rate is wrong as soon as prompt caching is on: cache reads
 * cost a fraction of it and cache writes cost more.
 */

/** USD per 1M tokens for one model, from ai_model_master. */
export interface Prices {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  /** Some models charge more once the whole prompt passes a size (Haiku 5.5: 100,000 tokens). */
  longPromptThreshold: number | null;
  /** Every price is multiplied by this above the threshold. */
  longPromptMultiplier: number;
}

export interface TokenUsage {
  /** Input tokens that were neither read from nor written to the cache. */
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
}

/** Everything the model read for this request, cached or not. Price tiers are decided on this. */
export const promptTokens = (u: TokenUsage) => u.input + u.cacheRead + u.cacheWrite5m + u.cacheWrite1h;

export function costUsd(u: TokenUsage, p: Prices): number {
  const tier = p.longPromptThreshold !== null && promptTokens(u) > p.longPromptThreshold ? p.longPromptMultiplier : 1;
  const perMillion =
    u.input * p.input +
    u.cacheWrite5m * p.cacheWrite5m +
    u.cacheWrite1h * p.cacheWrite1h +
    u.cacheRead * p.cacheRead +
    u.output * p.output;
  return (perMillion * tier) / 1_000_000;
}

/** The usage object of a Messages API response (only the fields read here). */
export interface ApiUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_creation?: { ephemeral_5m_input_tokens?: number | null; ephemeral_1h_input_tokens?: number | null } | null;
}

export function usageFromApi(u: ApiUsage): TokenUsage {
  const w5 = u.cache_creation?.ephemeral_5m_input_tokens ?? 0;
  const w1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  // Without the per-lifetime breakdown, charge every write at the dearer 1-hour rate rather than undercharge.
  const unsplit = Math.max(0, (u.cache_creation_input_tokens ?? 0) - w5 - w1h);
  return { input: u.input_tokens, output: u.output_tokens, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite5m: w5, cacheWrite1h: w1h + unsplit };
}

/** A reply that ended before the model reported usage: nothing was confirmed cached, so price it uncached. */
export function estimatedUsage(promptChars: number, replyChars: number): TokenUsage {
  return { input: Math.ceil(promptChars / 4), output: Math.ceil(replyChars / 4), cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 };
}

/** Reads the price columns of an ai_model_master row (numerics arrive as strings). */
export function pricesFromRow(r: { input_price_per_1m: string; output_price_per_1m: string; cache_read_price_per_1m: string; cache_write_5m_price_per_1m: string; cache_write_1h_price_per_1m: string; long_prompt_threshold: number | null; long_prompt_multiplier: string }): Prices {
  return {
    input: Number(r.input_price_per_1m), output: Number(r.output_price_per_1m),
    cacheRead: Number(r.cache_read_price_per_1m), cacheWrite5m: Number(r.cache_write_5m_price_per_1m), cacheWrite1h: Number(r.cache_write_1h_price_per_1m),
    longPromptThreshold: r.long_prompt_threshold, longPromptMultiplier: Number(r.long_prompt_multiplier) || 1,
  };
}

/** One model call inside a request: the main attempt, or a fallback model that took over. */
export interface Attempt { model: string; usage: TokenUsage }

/**
 * Prices each attempt at the prices of the model that ran it and adds them up.
 * A model missing from the price table is priced like the requested model and
 * reported in `unpriced`, so the row can be flagged instead of silently guessed.
 */
export function priceAttempts(attempts: Attempt[], priceOf: (model: string) => Prices | undefined, requested: Prices): { costUsd: number; usage: TokenUsage; unpriced: string[] } {
  const total: TokenUsage = { input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 };
  const unpriced: string[] = [];
  let cost = 0;
  for (const a of attempts) {
    const p = priceOf(a.model);
    if (!p && !unpriced.includes(a.model)) unpriced.push(a.model);
    cost += costUsd(a.usage, p ?? requested);
    total.input += a.usage.input; total.output += a.usage.output; total.cacheRead += a.usage.cacheRead; total.cacheWrite5m += a.usage.cacheWrite5m; total.cacheWrite1h += a.usage.cacheWrite1h;
  }
  return { costUsd: cost, usage: total, unpriced };
}

/** The attempts of a response: every entry of usage.iterations that carries tokens, or the top-level usage. */
export function attemptsFromApi(final: { model: string; usage: ApiUsage & { iterations?: unknown } }): Attempt[] {
  const its = Array.isArray(final.usage.iterations) ? (final.usage.iterations as (Partial<ApiUsage> & { model?: string })[]) : [];
  const counted = its.filter((i): i is ApiUsage & { model?: string } => typeof i.input_tokens === "number" && typeof i.output_tokens === "number");
  if (!counted.length) return [{ model: final.model, usage: usageFromApi(final.usage) }];
  return counted.map((i) => ({ model: i.model ?? final.model, usage: usageFromApi(i) }));
}
