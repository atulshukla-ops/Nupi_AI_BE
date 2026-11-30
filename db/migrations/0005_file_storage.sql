-- Phase 3: files are stored on the server. No new table: chat_attachments
-- already has storage_provider and storage_path, unused until now.
--
-- A row is created when a file is uploaded (chat_messages_id is NULL until it
-- is sent). Using the same file in another message adds another row that points
-- at the same stored object.

ALTER TABLE nupi_ai.chat_attachments
  ALTER COLUMN chat_messages_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS users_master_id bigint,                 -- owner; every read and delete filters on it
  ADD COLUMN IF NOT EXISTS sha256 character varying(64),           -- content hash: the same file uploaded twice is stored once
  ADD COLUMN IF NOT EXISTS file_kind character varying(20),        -- pdf | image | docx | text, decided from the bytes
  ADD COLUMN IF NOT EXISTS anthropic_file_id character varying(100), -- Anthropic Files API id; a cache that can be rebuilt from the stored object
  ADD COLUMN IF NOT EXISTS extracted_text text;                    -- text of Word and text files, sent to the model as a document

DO $$ BEGIN
  ALTER TABLE nupi_ai.chat_attachments ADD CONSTRAINT fk_chat_attachments_user FOREIGN KEY (users_master_id) REFERENCES nupi_ai.users_master (users_master_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Rows saved before this migration: take the owner from the chat they belong to.
UPDATE nupi_ai.chat_attachments a SET users_master_id = c.users_master_id
  FROM nupi_ai.chat_messages m JOIN nupi_ai.chat_master c ON c.chat_master_id = m.chat_master_id
  WHERE m.chat_messages_id = a.chat_messages_id AND a.users_master_id IS NULL;

CREATE INDEX IF NOT EXISTS chat_attachments_user_sha_idx ON nupi_ai.chat_attachments (users_master_id, sha256) WHERE is_deleted = false;
CREATE INDEX IF NOT EXISTS chat_attachments_message_idx ON nupi_ai.chat_attachments (chat_messages_id) WHERE is_deleted = false;
