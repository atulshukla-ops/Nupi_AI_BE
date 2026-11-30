-- Phase 6: the assistant can search a person's own earlier chats.
-- A full-text index over message text. 'simple' does no stemming, which suits
-- chats that mix English with names, product words and Hindi.
ALTER TABLE nupi_ai.chat_messages
  ADD COLUMN IF NOT EXISTS content_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', left(content, 200000))) STORED;

CREATE INDEX IF NOT EXISTS chat_messages_tsv_idx ON nupi_ai.chat_messages USING gin (content_tsv);
