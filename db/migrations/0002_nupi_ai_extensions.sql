-- NUPI AI additions on top of the CTO base schema (0001).
-- Same conventions: bigint identity from 1000, soft delete, audit columns.

-- ---------- Models: API code + list prices + access ----------
ALTER TABLE nupi_ai.ai_model_master
  ADD COLUMN IF NOT EXISTS model_code varchar(100),
  ADD COLUMN IF NOT EXISTS display_name varchar(100),
  ADD COLUMN IF NOT EXISTS input_price_per_1m numeric(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS output_price_per_1m numeric(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS founder_only boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX IF NOT EXISTS ai_model_master_code_uq ON nupi_ai.ai_model_master (model_code) WHERE is_deleted = false;

-- ---------- Teams (user types) with hidden prompt and monthly budget ----------
CREATE TABLE IF NOT EXISTS nupi_ai.user_type_master
(
    user_type_master_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    type_code character varying(50) NOT NULL,
    type_name character varying(100) NOT NULL,
    mascot_name character varying(100),
    system_prompt text NOT NULL DEFAULT '',
    default_model_id bigint,
    monthly_budget_usd numeric(10,2) NOT NULL DEFAULT 0,
    is_active boolean NOT NULL DEFAULT true,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT user_type_master_pkey PRIMARY KEY (user_type_master_id),
    CONSTRAINT user_type_master_code_uq UNIQUE (type_code),
    CONSTRAINT fk_user_type_master_model FOREIGN KEY (default_model_id) REFERENCES nupi_ai.ai_model_master (ai_model_master_id)
);

-- ---------- Users: Google identity, team, approval ----------
ALTER TABLE nupi_ai.users_master
  ALTER COLUMN password_hash DROP NOT NULL,  -- Google sign-in only; no local passwords
  ADD COLUMN IF NOT EXISTS full_name character varying(200),
  ADD COLUMN IF NOT EXISTS google_sub character varying(100),
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS job_title character varying(150),
  ADD COLUMN IF NOT EXISTS phone character varying(50),
  ADD COLUMN IF NOT EXISTS access_reason character varying(500),
  ADD COLUMN IF NOT EXISTS user_type_master_id bigint,
  ADD COLUMN IF NOT EXISTS approval_status character varying(20) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS approved_by bigint,
  ADD COLUMN IF NOT EXISTS approved_on timestamp without time zone,
  ADD COLUMN IF NOT EXISTS credits_paused boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS personal_instructions text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS tour_done boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS last_active_on timestamp without time zone;
DO $$ BEGIN
  ALTER TABLE nupi_ai.users_master ADD CONSTRAINT users_master_approval_status_check CHECK (approval_status IN ('pending','approved','rejected'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE nupi_ai.users_master ADD CONSTRAINT fk_users_master_user_type FOREIGN KEY (user_type_master_id) REFERENCES nupi_ai.user_type_master (user_type_master_id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS users_master_email_uq ON nupi_ai.users_master (lower(email)) WHERE is_deleted = false;
CREATE UNIQUE INDEX IF NOT EXISTS users_master_google_sub_uq ON nupi_ai.users_master (google_sub) WHERE is_deleted = false AND google_sub IS NOT NULL;

-- ---------- Sessions (httpOnly cookie holds a random token; only its hash is stored) ----------
CREATE TABLE IF NOT EXISTS nupi_ai.user_sessions
(
    user_sessions_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    users_master_id bigint NOT NULL,
    token_hash character varying(128) NOT NULL,
    user_agent character varying(300),
    ip character varying(100),
    expires_on timestamp without time zone NOT NULL,
    revoked boolean NOT NULL DEFAULT false,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT user_sessions_pkey PRIMARY KEY (user_sessions_id),
    CONSTRAINT user_sessions_token_uq UNIQUE (token_hash),
    CONSTRAINT fk_user_sessions_user FOREIGN KEY (users_master_id) REFERENCES nupi_ai.users_master (users_master_id)
);
CREATE INDEX IF NOT EXISTS user_sessions_user_idx ON nupi_ai.user_sessions (users_master_id);

-- ---------- Company-wide settings (key/value) ----------
CREATE TABLE IF NOT EXISTS nupi_ai.company_settings
(
    company_settings_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    setting_key character varying(100) NOT NULL,
    setting_value character varying(500) NOT NULL,
    description character varying(500),

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT company_settings_pkey PRIMARY KEY (company_settings_id),
    CONSTRAINT company_settings_key_uq UNIQUE (setting_key)
);

-- ---------- Prebuilt skills per team ----------
CREATE TABLE IF NOT EXISTS nupi_ai.skill_master
(
    skill_master_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    user_type_master_id bigint NOT NULL,
    slug character varying(100) NOT NULL,
    skill_name character varying(150) NOT NULL,
    description character varying(500),
    prompt_template text NOT NULL,
    icon character varying(100),
    is_enabled boolean NOT NULL DEFAULT true,
    sort_order integer NOT NULL DEFAULT 0,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT skill_master_pkey PRIMARY KEY (skill_master_id),
    CONSTRAINT fk_skill_master_user_type FOREIGN KEY (user_type_master_id) REFERENCES nupi_ai.user_type_master (user_type_master_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS skill_master_type_slug_uq ON nupi_ai.skill_master (user_type_master_id, slug) WHERE is_deleted = false;

-- ---------- Chats ----------
CREATE TABLE IF NOT EXISTS nupi_ai.chat_master
(
    chat_master_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    users_master_id bigint NOT NULL,
    title character varying(300) NOT NULL DEFAULT 'New chat',
    ai_model_master_id bigint,
    is_pinned boolean NOT NULL DEFAULT false,
    last_message_on timestamp without time zone,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT chat_master_pkey PRIMARY KEY (chat_master_id),
    CONSTRAINT fk_chat_master_user FOREIGN KEY (users_master_id) REFERENCES nupi_ai.users_master (users_master_id),
    CONSTRAINT fk_chat_master_model FOREIGN KEY (ai_model_master_id) REFERENCES nupi_ai.ai_model_master (ai_model_master_id)
);
CREATE INDEX IF NOT EXISTS chat_master_user_idx ON nupi_ai.chat_master (users_master_id, is_deleted);

CREATE TABLE IF NOT EXISTS nupi_ai.chat_messages
(
    chat_messages_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    chat_master_id bigint NOT NULL,
    role character varying(20) NOT NULL,
    content text NOT NULL DEFAULT '',
    ai_model_master_id bigint,
    skill_master_id bigint,
    rating smallint,
    is_stopped boolean NOT NULL DEFAULT false,
    request_tokens integer,
    response_tokens integer,
    cost_usd numeric(12,6),

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT chat_messages_pkey PRIMARY KEY (chat_messages_id),
    CONSTRAINT chat_messages_role_check CHECK (role IN ('user','assistant')),
    CONSTRAINT fk_chat_messages_chat FOREIGN KEY (chat_master_id) REFERENCES nupi_ai.chat_master (chat_master_id),
    CONSTRAINT fk_chat_messages_model FOREIGN KEY (ai_model_master_id) REFERENCES nupi_ai.ai_model_master (ai_model_master_id),
    CONSTRAINT fk_chat_messages_skill FOREIGN KEY (skill_master_id) REFERENCES nupi_ai.skill_master (skill_master_id)
);
CREATE INDEX IF NOT EXISTS chat_messages_chat_idx ON nupi_ai.chat_messages (chat_master_id, created_on);

CREATE TABLE IF NOT EXISTS nupi_ai.chat_attachments
(
    chat_attachments_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    chat_messages_id bigint NOT NULL,
    file_name character varying(300) NOT NULL,
    mime_type character varying(150) NOT NULL,
    size_bytes bigint NOT NULL DEFAULT 0,
    storage_provider character varying(50),      -- null until object storage is wired
    storage_path character varying(500),

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT chat_attachments_pkey PRIMARY KEY (chat_attachments_id),
    CONSTRAINT fk_chat_attachments_message FOREIGN KEY (chat_messages_id) REFERENCES nupi_ai.chat_messages (chat_messages_id)
);

-- ---------- Quota, logs and ledger: add USD alongside tokens ----------
ALTER TABLE nupi_ai.user_token_quota
  ADD COLUMN IF NOT EXISTS quota_usd numeric(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS consumed_usd numeric(12,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS period_start date;
CREATE UNIQUE INDEX IF NOT EXISTS user_token_quota_user_uq ON nupi_ai.user_token_quota (users_master_id) WHERE is_deleted = false;

ALTER TABLE nupi_ai.ai_request_logs
  ADD COLUMN IF NOT EXISTS user_type_master_id bigint,
  ADD COLUMN IF NOT EXISTS chat_messages_id bigint,
  ADD COLUMN IF NOT EXISTS cache_read_tokens integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cost_usd numeric(12,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status character varying(20) NOT NULL DEFAULT 'ok';
CREATE INDEX IF NOT EXISTS ai_request_logs_user_date_idx ON nupi_ai.ai_request_logs (users_master_id, log_date);
CREATE INDEX IF NOT EXISTS ai_request_logs_type_date_idx ON nupi_ai.ai_request_logs (user_type_master_id, log_date);

ALTER TABLE nupi_ai.token_ledger
  ADD COLUMN IF NOT EXISTS amount_usd numeric(12,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ai_request_logs_id bigint;

-- ---------- Admin audit trail ----------
CREATE TABLE IF NOT EXISTS nupi_ai.admin_audit_log
(
    admin_audit_log_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    actor_users_master_id bigint NOT NULL,
    action character varying(100) NOT NULL,
    target_type character varying(50),
    target_id bigint,
    details jsonb,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT admin_audit_log_pkey PRIMARY KEY (admin_audit_log_id),
    CONSTRAINT fk_admin_audit_log_actor FOREIGN KEY (actor_users_master_id) REFERENCES nupi_ai.users_master (users_master_id)
);
