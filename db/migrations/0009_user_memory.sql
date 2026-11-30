-- Phase 5: long-term memory. The one new table of the plan: nothing existing
-- can hold one row per remembered fact with its source, state and history.

CREATE TABLE IF NOT EXISTS nupi_ai.user_memory
(
    user_memory_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    users_master_id bigint NOT NULL,                       -- the only person this memory is ever used for
    category character varying(30) NOT NULL,
    content character varying(200) NOT NULL,               -- one short fact
    status character varying(20) NOT NULL DEFAULT 'active',
    is_pinned boolean NOT NULL DEFAULT false,              -- pinned memories are never expired and come first
    source character varying(20) NOT NULL,                 -- extracted (by the background job) | user (typed in Settings)
    source_chat_id bigint,
    source_message_id bigint,
    evidence_quote text,                                   -- the person's own words the fact was taken from
    supersedes_id bigint,                                  -- the older version this row replaced
    last_confirmed_on timestamp with time zone NOT NULL DEFAULT now(),

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT user_memory_pkey PRIMARY KEY (user_memory_id),
    CONSTRAINT fk_user_memory_user FOREIGN KEY (users_master_id) REFERENCES nupi_ai.users_master (users_master_id),
    CONSTRAINT fk_user_memory_chat FOREIGN KEY (source_chat_id) REFERENCES nupi_ai.chat_master (chat_master_id),
    CONSTRAINT fk_user_memory_supersedes FOREIGN KEY (supersedes_id) REFERENCES nupi_ai.user_memory (user_memory_id),
    CONSTRAINT user_memory_category_check CHECK (category IN ('role','project','preference','people','task','tool')),
    CONSTRAINT user_memory_status_check CHECK (status IN ('active','superseded','expired','deleted')),
    CONSTRAINT user_memory_source_check CHECK (source IN ('extracted','user'))
);
CREATE INDEX IF NOT EXISTS user_memory_user_status_idx ON nupi_ai.user_memory (users_master_id, status) WHERE is_deleted = false;

-- A person can switch memory off entirely.
ALTER TABLE nupi_ai.users_master
  ADD COLUMN IF NOT EXISTS memory_enabled boolean NOT NULL DEFAULT true;

-- A chat carries the memories it started with (so its cached prefix never changes),
-- remembers how far it has been read for new memories, and can opt out of both.
ALTER TABLE nupi_ai.chat_master
  ADD COLUMN IF NOT EXISTS memory_snapshot text,
  ADD COLUMN IF NOT EXISTS last_extracted_message_id bigint,
  ADD COLUMN IF NOT EXISTS is_temporary boolean NOT NULL DEFAULT false;

-- Chats already in progress keep the exact prompt they have been using: no memories are added to them.
UPDATE nupi_ai.chat_master SET memory_snapshot = '' WHERE system_prompt_snapshot IS NOT NULL AND memory_snapshot IS NULL;
