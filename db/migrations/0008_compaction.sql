-- Phase 4: long chats.
-- When a chat's prompt passes this many tokens, the model provider summarises
-- the older part and later requests send the summary instead (compaction).
-- NULL = off for that model. The lowest value the API accepts is 50000.
-- The original messages always stay in chat_messages.
ALTER TABLE nupi_ai.ai_model_master
  ADD COLUMN IF NOT EXISTS compaction_trigger integer;

DO $$ BEGIN
  ALTER TABLE nupi_ai.ai_model_master ADD CONSTRAINT ai_model_master_compaction_check CHECK (compaction_trigger IS NULL OR compaction_trigger >= 50000);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
