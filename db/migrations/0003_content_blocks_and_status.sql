-- Phase 1: the server stores exactly what it sent to the model, and every reply has a state.
-- Additive only. Existing rows keep content_blocks = NULL and are replayed from their text.

ALTER TABLE nupi_ai.chat_messages
  ADD COLUMN IF NOT EXISTS content_blocks jsonb,                              -- the content blocks sent to / received from the model
  ADD COLUMN IF NOT EXISTS status character varying(20) NOT NULL DEFAULT 'complete',
  ADD COLUMN IF NOT EXISTS stop_reason character varying(30),                 -- the model's stop_reason for assistant rows
  ADD COLUMN IF NOT EXISTS request_id uuid;                                   -- idempotency key of the send that produced an assistant row

DO $$ BEGIN
  ALTER TABLE nupi_ai.chat_messages ADD CONSTRAINT chat_messages_status_check
    CHECK (status IN ('streaming','complete','stopped','truncated','error','interrupted'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Replies that were stopped before this migration keep their meaning.
UPDATE nupi_ai.chat_messages SET status = 'stopped' WHERE is_stopped = true AND status = 'complete';

-- One reply per send: a retried request finds the first reply instead of generating (and charging) twice.
CREATE UNIQUE INDEX IF NOT EXISTS chat_messages_request_uq
  ON nupi_ai.chat_messages (request_id) WHERE request_id IS NOT NULL;
