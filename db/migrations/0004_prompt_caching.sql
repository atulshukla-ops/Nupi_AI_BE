-- Phase 2: prompt caching and cache-aware billing.
-- No new tables: prices live on ai_model_master, usage on ai_request_logs,
-- and the per-chat prompt snapshot on chat_master.

-- ---------- Models: the three cache prices and the long-prompt price step ----------
ALTER TABLE nupi_ai.ai_model_master
  ADD COLUMN IF NOT EXISTS cache_read_price_per_1m numeric(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cache_write_5m_price_per_1m numeric(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cache_write_1h_price_per_1m numeric(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS long_prompt_threshold integer,                       -- prompt tokens above which every price is multiplied
  ADD COLUMN IF NOT EXISTS long_prompt_multiplier numeric(6,2) NOT NULL DEFAULT 1;

-- List prices from Anthropic's pricing page, checked 30 Nov 2026 (USD per 1M tokens).
UPDATE nupi_ai.ai_model_master SET cache_read_price_per_1m = 0.25, cache_write_5m_price_per_1m = 12.5,  cache_write_1h_price_per_1m = 20
  WHERE model_code = 'claude-fable-5-1'  AND cache_read_price_per_1m = 0;
UPDATE nupi_ai.ai_model_master SET cache_read_price_per_1m = 0.20, cache_write_5m_price_per_1m = 5,     cache_write_1h_price_per_1m = 8
  WHERE model_code = 'claude-opus-5-5'   AND cache_read_price_per_1m = 0;
UPDATE nupi_ai.ai_model_master SET cache_read_price_per_1m = 0.10, cache_write_5m_price_per_1m = 2.5,   cache_write_1h_price_per_1m = 4
  WHERE model_code = 'claude-sonnet-5-5' AND cache_read_price_per_1m = 0;
UPDATE nupi_ai.ai_model_master SET cache_read_price_per_1m = 0.01, cache_write_5m_price_per_1m = 0.125, cache_write_1h_price_per_1m = 0.20,
                                   long_prompt_threshold = 100000, long_prompt_multiplier = 5
  WHERE model_code = 'claude-haiku-5-5'  AND cache_read_price_per_1m = 0;
-- Any other model: Anthropic's standard multipliers of its own input price, so no model is ever cached for free.
UPDATE nupi_ai.ai_model_master SET cache_read_price_per_1m = input_price_per_1m * 0.1, cache_write_5m_price_per_1m = input_price_per_1m * 1.25, cache_write_1h_price_per_1m = input_price_per_1m * 2
  WHERE cache_read_price_per_1m = 0 AND input_price_per_1m > 0;

-- ---------- Usage: cache writes by lifetime (cache_read_tokens already exists) ----------
-- request_tokens now holds the whole prompt (uncached + cache read + cache written).
ALTER TABLE nupi_ai.ai_request_logs
  ADD COLUMN IF NOT EXISTS cache_write_5m_tokens integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cache_write_1h_tokens integer NOT NULL DEFAULT 0;

-- ---------- Chats: the prompt a chat started with ----------
-- Taken at the chat's first message and reused for every later one, so the
-- start of the request never changes and stays cached. An admin's prompt edit
-- or a change to personal instructions applies to new chats.
ALTER TABLE nupi_ai.chat_master
  ADD COLUMN IF NOT EXISTS system_prompt_snapshot text,
  ADD COLUMN IF NOT EXISTS instructions_snapshot text;
