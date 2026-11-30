-- Phase 7: budgets that cannot be overshot, and "zero means zero".
-- No new tables: a reservation is an ai_request_logs row.

-- ---------- Reservations live in ai_request_logs ----------
-- Before a model call the row is inserted with status 'reserved' and the
-- estimated cost. Spend is summed from this table, so a reservation counts
-- against every budget at once. After the call the same row is updated with
-- the real tokens and cost. A reserved row past expires_on belongs to a
-- request that died and is closed by the reaper.
ALTER TABLE nupi_ai.ai_request_logs
  ALTER COLUMN response_time DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS request_id uuid,                             -- idempotency key of the send
  ADD COLUMN IF NOT EXISTS kind character varying(20) NOT NULL DEFAULT 'chat',  -- what the call was for; 'chat' today
  ADD COLUMN IF NOT EXISTS served_model_id bigint,                      -- the model that actually produced the tokens on this row
  ADD COLUMN IF NOT EXISTS stop_reason character varying(30),
  ADD COLUMN IF NOT EXISTS expires_on timestamptz;

CREATE INDEX IF NOT EXISTS ai_request_logs_reserved_idx ON nupi_ai.ai_request_logs (expires_on) WHERE status = 'reserved';
CREATE INDEX IF NOT EXISTS ai_request_logs_message_idx ON nupi_ai.ai_request_logs (chat_messages_id);

-- ---------- Zero means zero ----------
-- Until now a budget of 0 meant "no limit". From now on "no limit" is an
-- explicit flag and 0 means no spending.
ALTER TABLE nupi_ai.user_token_quota ADD COLUMN IF NOT EXISTS is_unlimited boolean NOT NULL DEFAULT false;
ALTER TABLE nupi_ai.user_type_master ADD COLUMN IF NOT EXISTS is_unlimited boolean NOT NULL DEFAULT false;

-- Existing rows keep exactly the behaviour they have today: whoever had 0
-- (unlimited under the old rule) is marked unlimited. Runs once, with this
-- migration; people and teams created afterwards start limited.
-- Review these in the admin console and give each a real amount.
UPDATE nupi_ai.user_token_quota SET is_unlimited = true WHERE quota_usd = 0 AND is_deleted = false;
UPDATE nupi_ai.user_type_master SET is_unlimited = true WHERE monthly_budget_usd = 0 AND is_deleted = false;
