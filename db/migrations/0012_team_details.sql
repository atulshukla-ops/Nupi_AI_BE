-- Teams become editable by admins: the wording and look that used to be fixed in the code
-- are stored on the team's own row. No new table: user_type_master already holds one row per team.
-- A blank value means "use the built-in wording" (see teamMeta in src/shared/user-types.ts),
-- so the seven original teams need no backfill.
ALTER TABLE nupi_ai.user_type_master
  ADD COLUMN IF NOT EXISTS plural_name character varying(100),
  ADD COLUMN IF NOT EXISTS who character varying(150),
  ADD COLUMN IF NOT EXISTS personality character varying(150),
  ADD COLUMN IF NOT EXISTS tagline character varying(200),
  -- which of the seven built-in mascots and colours the team uses
  ADD COLUMN IF NOT EXISTS look character varying(20),
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
