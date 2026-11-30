/**
 * Seeds reference data. Idempotent and additive: existing rows are never
 * changed or removed (ON CONFLICT DO NOTHING / insert-if-missing).
 *   pnpm db:seed              roles, screens, models, teams, skills, settings, bootstrap admins
 *   SEED_DEMO=1 pnpm db:seed  additionally inserts the demo people from the prototype
 *   SEED_TEAM_BUDGETS=default pre-fills team budgets from seed.json instead of leaving them at 0 for the founder to allocate
 */
import { Client } from "pg";
import { loadEnv } from "./env";
import { dbConfig } from "../src/server/db-config";
import seed from "../src/shared/seed/seed.json";
import { SEED_USERS } from "../src/shared/seed/users";
import { USER_TYPES, USER_TYPE_ORDER, MODELS, MODEL_CACHE_PRICES, MODEL_ORDER, COMPANY } from "../src/shared/user-types";

loadEnv();
const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL is not set"); process.exit(1); }
const c = new Client(dbConfig(url));
const SYSTEM = 0; // created_by for seed rows

async function main() {
  await c.connect();
  await c.query(`SET search_path = nupi_ai`);
  await c.query(`SET lock_timeout = '5s'`);
  await c.query("BEGIN");

  // Roles and admin screens
  for (const [name, desc] of [["Admin", "Founders only. Full control, can assign roles."], ["SubAdmin", "Acts on behalf of an admin: approvals, credits, access, prompts, skills."], ["Member", "Regular teammate."]]) {
    await c.query(`INSERT INTO role_master (role_name, description, created_by, created_on) SELECT $1::varchar,$2::varchar,$3::bigint,now() WHERE NOT EXISTS (SELECT 1 FROM role_master WHERE role_name=$1::varchar AND is_deleted=false)`, [name, desc, SYSTEM]);
  }
  for (const [name, code] of [["Approvals", "admin.approvals"], ["Users by type", "admin.users"], ["Credit allocation", "admin.credits"], ["Credit usage", "admin.usage"], ["Type settings", "admin.types"]]) {
    await c.query(`INSERT INTO screen_master (screen_name, screen_code, created_by, created_on) SELECT $1::varchar,$2::varchar,$3::bigint,now() WHERE NOT EXISTS (SELECT 1 FROM screen_master WHERE screen_code=$2::varchar AND is_deleted=false)`, [name, code, SYSTEM]);
  }
  await c.query(`
    INSERT INTO role_screen_mapping (role_master_id, screen_master_id, can_view, can_create, can_edit, can_delete, created_by, created_on)
    SELECT r.role_master_id, s.screen_master_id, true, true, true, r.role_name='Admin', $1, now()
    FROM role_master r CROSS JOIN screen_master s
    WHERE r.role_name IN ('Admin','SubAdmin') AND r.is_deleted=false AND s.is_deleted=false
      AND NOT EXISTS (SELECT 1 FROM role_screen_mapping m WHERE m.role_master_id=r.role_master_id AND m.screen_master_id=s.screen_master_id AND m.is_deleted=false)`, [SYSTEM]);

  // Models
  for (let i = 0; i < MODEL_ORDER.length; i++) {
    const id = MODEL_ORDER[i]; const m = MODELS[id];
    await c.query(`INSERT INTO ai_model_master (model_name, provider_name, model_code, display_name, input_price_per_1m, output_price_per_1m, founder_only, sort_order, created_by, created_on)
      SELECT $1::varchar,'anthropic',$2::varchar,$3::varchar,$4::numeric,$5::numeric,$6::boolean,$7::int,$8::bigint,now() WHERE NOT EXISTS (SELECT 1 FROM ai_model_master WHERE model_code=$2::varchar AND is_deleted=false)`,
      [m.label, id, m.label, m.inPer1M, m.outPer1M, id === "claude-fable-5-1", i, SYSTEM]);
    // Cache prices: fill them in only where they are still blank, so an admin's later edit is never overwritten.
    const cp = MODEL_CACHE_PRICES[id];
    await c.query(`UPDATE ai_model_master SET cache_read_price_per_1m=$2::numeric, cache_write_5m_price_per_1m=$3::numeric, cache_write_1h_price_per_1m=$4::numeric, long_prompt_threshold=$5::int, long_prompt_multiplier=$6::numeric
      WHERE model_code=$1::varchar AND is_deleted=false AND cache_read_price_per_1m=0`,
      [id, cp.cacheRead, cp.cacheWrite5m, cp.cacheWrite1h, cp.longPromptThreshold, cp.longPromptMultiplier]);
  }

  // Teams + skills
  const types = (seed as { types: Record<string, { monthlyBudgetUsd: number; defaultModel: string; systemPrompt: string; skills: { slug: string; name: string; description: string; template: string; icon?: string; enabled: boolean }[] }> }).types;
  for (const code of USER_TYPE_ORDER) {
    const t = types[code]; const meta = USER_TYPES[code];
    await c.query(`INSERT INTO user_type_master (type_code, type_name, mascot_name, system_prompt, default_model_id, monthly_budget_usd, is_unlimited, created_by, created_on)
      SELECT $1::varchar,$2::varchar,$3::varchar,$4::text,(SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$5::varchar AND is_deleted=false),$6::numeric,($6::numeric = 0),$7::bigint,now()
      WHERE NOT EXISTS (SELECT 1 FROM user_type_master WHERE type_code=$1::varchar)`,
      [code, meta.label, meta.mascot, t.systemPrompt, t.defaultModel, process.env.SEED_TEAM_BUDGETS === "default" ? t.monthlyBudgetUsd : 0, SYSTEM]);
    let order = 0;
    for (const k of t.skills) {
      await c.query(`INSERT INTO skill_master (user_type_master_id, slug, skill_name, description, prompt_template, icon, is_enabled, sort_order, created_by, created_on)
        SELECT u.user_type_master_id,$2::varchar,$3::varchar,$4::varchar,$5::text,$6::varchar,$7::boolean,$8::int,$9::bigint,now() FROM user_type_master u WHERE u.type_code=$1::varchar
          AND NOT EXISTS (SELECT 1 FROM skill_master s WHERE s.user_type_master_id=u.user_type_master_id AND s.slug=$2::varchar AND s.is_deleted=false)`,
        [code, k.slug, k.name, k.description, k.template, k.icon ?? null, k.enabled, order++, SYSTEM]);
    }
  }

  // Company settings
  for (const [k, v, d] of [["monthly_credit_usd", String(COMPANY.monthlyCreditUsd), "Company-wide monthly model credit (USD)"], ["daily_message_cap", String(COMPANY.dailyMessageCap), "Messages per user per day"], ["allowed_domain", COMPANY.allowedDomain, "Google Workspace domain allowed to sign in"]]) {
    await c.query(`INSERT INTO company_settings (setting_key, setting_value, description, created_by, created_on) VALUES ($1,$2,$3,$4,now()) ON CONFLICT (setting_key) DO NOTHING`, [k, v, d, SYSTEM]);
  }

  // Bootstrap admins: approved founders with the Admin role
  const admins = (process.env.NEXT_PUBLIC_ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  for (const email of admins) {
    // Admins start with no credit; the founder allocates team budgets and personal credits on first run.
    await upsertUser({ email, fullName: email.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()), type: "founder", status: "approved", role: "Admin", credit: 0, jobTitle: "Founder" });
  }

  if (process.env.SEED_DEMO === "1") {
    for (const u of SEED_USERS) {
      if (admins.includes(u.email.toLowerCase())) continue;
      await upsertUser({ email: u.email, fullName: u.fullName, type: u.type, status: u.status, role: u.isAdmin ? "Admin" : "Member", credit: u.creditBudgetUsd, jobTitle: u.jobTitle, phone: u.phone, reason: u.reason, active: u.active });
    }
  }

  await c.query("COMMIT");
  await c.end();
  console.log("seed complete");
}

async function upsertUser(u: { email: string; fullName: string; type: string; status: string; role: string; credit: number; jobTitle?: string; phone?: string; reason?: string; active?: boolean }) {
  const exists = await c.query(`SELECT users_master_id FROM users_master WHERE lower(email)=lower($1) AND is_deleted=false`, [u.email]);
  if (exists.rowCount) return; // never modify an existing person
  const r = await c.query<{ users_master_id: string }>(`INSERT INTO users_master (username, email, full_name, job_title, phone, access_reason, user_type_master_id, approval_status, is_active, approved_on, created_by, created_on)
    VALUES ($1::varchar,$1::varchar,$2::varchar,$3::varchar,$4::varchar,$5::varchar,(SELECT user_type_master_id FROM user_type_master WHERE type_code=$6::varchar),$7::varchar,$8::boolean,CASE WHEN $7::varchar='approved' THEN now() END,$9::bigint,now()) RETURNING users_master_id`,
    [u.email.toLowerCase(), u.fullName, u.jobTitle ?? null, u.phone ?? null, u.reason ?? null, u.type, u.status, u.active ?? true, SYSTEM]);
  const id = r.rows[0].users_master_id;
  await c.query(`INSERT INTO user_role_mapping (users_master_id, role_master_id, created_by, created_on) SELECT $1::bigint, role_master_id, $3::bigint, now() FROM role_master WHERE role_name=$2::varchar AND is_deleted=false`, [id, u.role, SYSTEM]);
  await c.query(`INSERT INTO user_token_quota (users_master_id, total_quota, consumed_tokens, reset_frequency, quota_usd, is_unlimited, period_start, created_by, created_on) VALUES ($1,0,0,'Monthly',$2,($2::numeric = 0 AND $4::boolean),date_trunc('month', now())::date,$3,now())`, [id, u.credit, SYSTEM, u.role === "Admin"]);
  console.log(`user  ${u.email} (${u.type}, ${u.status}, ${u.role})`);
}

main().catch(async (e) => { console.error(e); try { await c.query("ROLLBACK"); } catch {} process.exit(1); });
