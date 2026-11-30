-- Phase 8: a reply survives the browser going away.
-- While a reply is being written its text is saved every few seconds and
-- heartbeat_on is refreshed. A 'streaming' row whose heartbeat has stopped
-- belongs to a server that died; the reaper closes it and keeps the text.
ALTER TABLE nupi_ai.chat_messages
  ADD COLUMN IF NOT EXISTS heartbeat_on timestamptz;
