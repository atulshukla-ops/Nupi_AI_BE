-- Several skills on one message (up to three, picked together).
-- skill_master_id keeps the first one, as before; skill_ids holds all of them in the order picked.
ALTER TABLE nupi_ai.chat_messages
  ADD COLUMN IF NOT EXISTS skill_ids bigint[];
