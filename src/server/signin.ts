import "server-only";
import { q, one, withTransaction } from "./db";
import { companySettings, loadUserByEmail, toUser, typeId, type UserRow } from "./repo";
import { createSession, HttpError, requestMeta } from "./auth";
import type { UserType } from "@/shared/types";

export type SignInOutcome = "existing" | "new" | "pending" | "wrong-domain" | "switched-off" | "rejected";

export interface Identity { email: string; name: string; picture?: string; sub?: string }

/**
 * Shared sign-in logic for Google and the dev picker.
 * Every login goes through approval: unknown people become pending users
 * (with the team they picked) and get a session so they can finish details
 * and see the waiting page. Existing people get a session only if approved
 * and switched on.
 */
export async function signIn(id: Identity, pickedType: UserType | null): Promise<{ outcome: SignInOutcome }> {
  const { allowedDomain } = await companySettings();
  if (id.email.split("@")[1]?.toLowerCase() !== allowedDomain) return { outcome: "wrong-domain" };
  const { ip, device } = await requestMeta();

  const row = await loadUserByEmail(id.email);
  if (row) {
    const u = toUser(row as UserRow);
    // Keep Google identity fresh.
    await q(`UPDATE users_master SET google_sub=COALESCE($2,google_sub), avatar_url=COALESCE(NULLIF($3,''),avatar_url), full_name=COALESCE(NULLIF(full_name,''),NULLIF($4,'')), modified_on=now(), modified_by=users_master_id WHERE users_master_id=$1::bigint`, [u.id, id.sub ?? null, id.picture ?? "", id.name]);
    if (u.status === "rejected") return { outcome: "rejected" };
    if (u.status === "pending") { await createSession(u.id); return { outcome: "pending" }; }
    if (!u.active) return { outcome: "switched-off" };
    await createSession(u.id);
    return { outcome: "existing" };
  }

  // A new person must say which team they are on. There is no default: falling
  // back to any team (least of all Founders) would hand out access nobody chose.
  if (!pickedType) throw new HttpError(400, "Pick your team before signing in", "team-required");

  // The person, their role and their quota row are created together or not at all.
  await withTransaction(async () => {
    const r = await one<{ users_master_id: string }>(
      `INSERT INTO users_master (username, email, full_name, google_sub, avatar_url, user_type_master_id, approval_status, is_active, created_by, created_on, creator_ip, creator_device)
       VALUES ($1,$1,$2,$3,$4,$5::bigint,'pending',true,0,now(),$6,$7) RETURNING users_master_id`,
      [id.email, id.name || id.email.split("@")[0], id.sub ?? null, id.picture || null, await typeId(pickedType), ip, device]);
    const newId = r!.users_master_id;
    await q(`INSERT INTO user_role_mapping (users_master_id, role_master_id, created_by, created_on) SELECT $1::bigint, role_master_id, $1::bigint, now() FROM role_master WHERE role_name='Member' AND is_deleted=false`, [newId]);
    await q(`INSERT INTO user_token_quota (users_master_id, total_quota, consumed_tokens, reset_frequency, quota_usd, period_start, created_by, created_on) VALUES ($1::bigint,0,0,'Monthly',0,date_trunc('month', now())::date,$1::bigint,now())`, [newId]);
    await createSession(newId);
  });
  return { outcome: "new" };
}
