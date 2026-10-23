CREATE TABLE IF NOT EXISTS nupi_ai.role_master
(
    role_master_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    role_name character varying(100) NOT NULL,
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
    CONSTRAINT role_master_pkey PRIMARY KEY (role_master_id)
);

CREATE TABLE IF NOT EXISTS nupi_ai.screen_master
(
    screen_master_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    screen_name character varying(100) NOT NULL,
    screen_code character varying(100) NOT NULL,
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
    CONSTRAINT screen_master_pkey PRIMARY KEY (screen_master_id)
);

CREATE TABLE IF NOT EXISTS nupi_ai.role_screen_mapping
(
    role_screen_mapping_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    role_master_id bigint NOT NULL,
    screen_master_id bigint NOT NULL,
    can_view boolean NOT NULL DEFAULT true,
    can_create boolean NOT NULL DEFAULT false,
    can_edit boolean NOT NULL DEFAULT false,
    can_delete boolean NOT NULL DEFAULT false,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT role_screen_mapping_pkey PRIMARY KEY (role_screen_mapping_id),
    CONSTRAINT fk_role_screen_mapping_role FOREIGN KEY (role_master_id) REFERENCES nupi_ai.role_master (role_master_id),
    CONSTRAINT fk_role_screen_mapping_screen FOREIGN KEY (screen_master_id) REFERENCES nupi_ai.screen_master (screen_master_id)
);

CREATE TABLE IF NOT EXISTS nupi_ai.users_master
(
    users_master_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    username character varying(100) NOT NULL,
    email character varying(255) NOT NULL,
    password_hash character varying(255) NOT NULL,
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
    CONSTRAINT users_master_pkey PRIMARY KEY (users_master_id)
);

CREATE TABLE IF NOT EXISTS nupi_ai.user_role_mapping
(
    user_role_mapping_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    users_master_id bigint NOT NULL,
    role_master_id bigint NOT NULL,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT user_role_mapping_pkey PRIMARY KEY (user_role_mapping_id),
    CONSTRAINT fk_user_role_mapping_user FOREIGN KEY (users_master_id) REFERENCES nupi_ai.users_master (users_master_id),
    CONSTRAINT fk_user_role_mapping_role FOREIGN KEY (role_master_id) REFERENCES nupi_ai.role_master (role_master_id)
);

CREATE TABLE IF NOT EXISTS nupi_ai.ai_model_master
(
    ai_model_master_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    model_name character varying(100) NOT NULL,
    provider_name character varying(100) NOT NULL,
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
    CONSTRAINT ai_model_master_pkey PRIMARY KEY (ai_model_master_id)
);

CREATE TABLE IF NOT EXISTS nupi_ai.user_token_quota
(
    user_token_quota_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    users_master_id bigint NOT NULL,
    total_quota bigint NOT NULL,
    consumed_tokens bigint NOT NULL DEFAULT 0,
    reset_frequency character varying(50) NOT NULL,
    expires_at timestamp without time zone,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT user_token_quota_pkey PRIMARY KEY (user_token_quota_id),
    CONSTRAINT fk_user_token_quota_user FOREIGN KEY (users_master_id) REFERENCES nupi_ai.users_master (users_master_id)
);

CREATE TABLE IF NOT EXISTS nupi_ai.user_ai_model_mapping
(
    user_ai_model_mapping_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    users_master_id bigint NOT NULL,
    ai_model_master_id bigint NOT NULL,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT user_ai_model_mapping_pkey PRIMARY KEY (user_ai_model_mapping_id),
    CONSTRAINT fk_user_ai_model_mapping_user FOREIGN KEY (users_master_id) REFERENCES nupi_ai.users_master (users_master_id),
    CONSTRAINT fk_user_ai_model_mapping_model FOREIGN KEY (ai_model_master_id) REFERENCES nupi_ai.ai_model_master (ai_model_master_id)
);

CREATE TABLE IF NOT EXISTS nupi_ai.ai_request_logs
(
    ai_request_logs_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    users_master_id bigint NOT NULL,
    ai_model_master_id bigint NOT NULL,
    request_payload text NOT NULL,
    request_tokens integer NOT NULL,
    response_payload text,
    response_tokens integer,
    request_time timestamp without time zone NOT NULL,
    response_time timestamp without time zone NOT NULL,
    log_date date NOT NULL,

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT ai_request_logs_pkey PRIMARY KEY (ai_request_logs_id),
    CONSTRAINT fk_ai_request_logs_user FOREIGN KEY (users_master_id) REFERENCES nupi_ai.users_master (users_master_id),
    CONSTRAINT fk_ai_request_logs_model FOREIGN KEY (ai_model_master_id) REFERENCES nupi_ai.ai_model_master (ai_model_master_id)
);

CREATE TABLE IF NOT EXISTS nupi_ai.token_ledger
(
    token_ledger_id bigint NOT NULL GENERATED ALWAYS AS IDENTITY ( INCREMENT 1 START 1000 MINVALUE 1 MAXVALUE 9223372036854775807 CACHE 1 ),
    users_master_id bigint NOT NULL,
    transaction_type character varying(20) NOT NULL,
    opening_balance bigint NOT NULL,
    debit bigint NOT NULL DEFAULT 0,
    credit bigint NOT NULL DEFAULT 0,
    closing_balance bigint NOT NULL,
    remarks character varying(500),

    is_deleted boolean NOT NULL DEFAULT false,
    created_by bigint NOT NULL,
    created_on timestamp without time zone NOT NULL,
    creator_ip character varying(100),
    creator_device character varying(100),
    modified_by bigint,
    modified_on timestamp without time zone,
    modifier_ip character varying(100),
    modifier_device character varying(100),
    CONSTRAINT token_ledger_pkey PRIMARY KEY (token_ledger_id),
    CONSTRAINT fk_token_ledger_user FOREIGN KEY (users_master_id) REFERENCES nupi_ai.users_master (users_master_id),
    CONSTRAINT token_ledger_transaction_type_check CHECK (transaction_type IN ('Debit', 'Credit'))
);