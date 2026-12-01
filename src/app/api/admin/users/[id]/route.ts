/**
 * PATCH { action, value }  action ∈ approve(credit) | reject | active(bool) | pause(bool) | credit(number) | role("member"|"subadmin"|"admin") | team(type)
 * Admins and sub-admins may do everything here; granting/revoking Admin is limited to admins.
 * DELETE                   soft-deletes the person and ends their sessions
 */
import { requireAdmin, errorResponse, HttpError, requestMeta } from "@/server/auth";
import { q, one, withTransaction } from "@/server/db";
import { adminUserAction, parseBody, parseId } from "@/server/schemas";
import { audit, listUsers, loadUserById, toUser, typeId, type UserRow } from "@/server/repo";
export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

async function teamRemaining(userId: string) {
  const r = await one<{ budget: string; assigned: string }>(`
    SELECT t.monthly_budget_usd AS budget,
      COALESCE((SELECT sum(k.quota_usd) FROM users_master x JOIN user_token_quota k ON k.users_master_id=x.users_master_id AND k.is_deleted=false
                WHERE x.user_type_master_id=u.user_type_master_id AND x.approval_status='approved' AND x.is_deleted=false AND x.users_master_id<>u.users_master_id),0) AS assigned
    FROM users_master u JOIN user_type_master t ON t.user_type_master_id=u.user_type_master_id WHERE u.users_master_id=$1::bigint`, [userId]);
  return Math.max(0, Number(r?.budget ?? 0) - Number(r?.assigned ?? 0));
}

/** What is left to hand out in a team's monthly budget, not counting this person. */
async function teamRemainingIn(type: string, userId: string) {
  const r = await one<{ budget: string; assigned: string }>(`
    SELECT t.monthly_budget_usd AS budget,
      COALESCE((SELECT sum(k.quota_usd) FROM users_master x JOIN user_token_quota k ON k.users_master_id=x.users_master_id AND k.is_deleted=false
                WHERE x.user_type_master_id=t.user_type_master_id AND x.approval_status='approved' AND x.is_deleted=false AND x.users_master_id<>$2::bigint),0) AS assigned
    FROM user_type_master t WHERE t.type_code=$1`, [type, userId]);
  return Math.max(0, Number(r?.budget ?? 0) - Number(r?.assigned ?? 0));
}

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const me = await requireAdmin();
    const id = parseId((await params).id, "user");
    const b = await parseBody(req, adminUserAction);
    const target = await loadUserById(id);
    if (!target || target.is_deleted) throw new HttpError(404, "User not found");
    const { ip, device } = await requestMeta();
    const t = toUser(target as UserRow);
    const stamp = `modified_by=${Number(me.id)}, modified_on=now()`;

    // The change and its audit row are written together or not at all.
    await withTransaction(async () => {
    switch (b.action) {
      case "approve": {
        const credit = b.value;
        const remaining = await teamRemaining(id);
        if (credit > remaining + 1e-6) throw new HttpError(400, `Only $${remaining.toFixed(0)} of the team budget is left to assign`);
        await q(`UPDATE users_master SET approval_status='approved', approved_by=$2::bigint, approved_on=now(), ${stamp} WHERE users_master_id=$1::bigint`, [id, me.id]);
        await q(`UPDATE user_token_quota SET quota_usd=$2, is_unlimited=false, ${stamp} WHERE users_master_id=$1::bigint AND is_deleted=false`, [id, credit]);
        await q(`INSERT INTO token_ledger (users_master_id, transaction_type, opening_balance, debit, credit, closing_balance, remarks, amount_usd, created_by, created_on) VALUES ($1::bigint,'Credit',0,0,0,0,'Monthly credit assigned at approval',$2,$3::bigint,now())`, [id, credit, me.id]);
        break;
      }
      case "reject":
        await q(`UPDATE users_master SET approval_status='rejected', ${stamp} WHERE users_master_id=$1::bigint`, [id]);
        await q(`UPDATE user_sessions SET revoked=true WHERE users_master_id=$1::bigint`, [id]);
        break;
      case "active": {
        if (t.isAdmin && !b.value) throw new HttpError(400, "An admin cannot be switched off");
        await q(`UPDATE users_master SET is_active=$2, ${stamp} WHERE users_master_id=$1::bigint`, [id, !!b.value]);
        if (!b.value) await q(`UPDATE user_sessions SET revoked=true WHERE users_master_id=$1::bigint`, [id]);
        break;
      }
      case "pause":
        await q(`UPDATE users_master SET credits_paused=$2, ${stamp} WHERE users_master_id=$1::bigint`, [id, !!b.value]);
        break;
      case "credit": {
        const credit = b.value;
        const remaining = await teamRemaining(id);
        if (credit > remaining + 1e-6) throw new HttpError(400, `Only $${remaining.toFixed(0)} of the team budget is left to assign`);
        const prev = t.creditBudgetUsd;
        await q(`UPDATE user_token_quota SET quota_usd=$2, is_unlimited=false, ${stamp} WHERE users_master_id=$1::bigint AND is_deleted=false`, [id, credit]);
        await q(`INSERT INTO token_ledger (users_master_id, transaction_type, opening_balance, debit, credit, closing_balance, remarks, amount_usd, created_by, created_on) VALUES ($1::bigint,$4,0,0,0,0,'Credit changed by admin',$2,$3::bigint,now())`, [id, Math.abs(credit - prev), me.id, credit >= prev ? "Credit" : "Debit"]);
        break;
      }
      case "unlimited":
        await q(`UPDATE user_token_quota SET is_unlimited=$2, ${stamp} WHERE users_master_id=$1::bigint AND is_deleted=false`, [id, b.value]);
        break;
      case "team": {
        if (t.type === b.value) throw new HttpError(400, "They are already on that team");
        const newTeamId = await typeId(b.value); // refuses a team that does not exist or was deleted
        if (t.id === me.id) throw new HttpError(400, "You cannot move yourself to another team");
        if (t.isAdmin) throw new HttpError(400, "An admin must stay on the Founders team. Remove the Admin role first");
        // Founders can use every team's skills and the founder-only models, so only a full admin decides who is one.
        if (!me.isAdmin && (b.value === "founder" || t.type === "founder")) throw new HttpError(403, "Only an admin can move someone into or out of the Founders team");
        if (t.status === "approved" && !t.creditUnlimited) {
          const remaining = await teamRemainingIn(b.value, id);
          if (t.creditBudgetUsd > remaining + 1e-6) throw new HttpError(400, `Their monthly limit is $${t.creditBudgetUsd.toFixed(0)} but only $${remaining.toFixed(0)} of that team's budget is left to assign. Lower their limit first`);
        }
        // Only the person's team changes. Requests already logged keep the team they were spent in,
        // and chats already started keep the team prompt they began with.
        await q(`UPDATE users_master SET user_type_master_id=$2::bigint, ${stamp} WHERE users_master_id=$1::bigint`, [id, newTeamId]);
        break;
      }
      case "role": {
        const role = b.value === "admin" ? "Admin" : b.value === "subadmin" ? "SubAdmin" : "Member";
        if (role === "Admin" && t.type !== "founder") throw new HttpError(400, "Only a Founder can be an admin");
        if (t.id === me.id) throw new HttpError(400, "You cannot change your own role");
        // Sub-admins may name or remove other sub-admins; only a full admin may grant or revoke Admin.
        if (!me.isAdmin && (role === "Admin" || t.isAdmin)) throw new HttpError(403, "Only an admin can grant or remove the Admin role");
        await q(`UPDATE user_role_mapping SET is_deleted=true, ${stamp} WHERE users_master_id=$1::bigint AND is_deleted=false`, [id]);
        await q(`INSERT INTO user_role_mapping (users_master_id, role_master_id, created_by, created_on) SELECT $1::bigint, role_master_id, $3::bigint, now() FROM role_master WHERE role_name=$2 AND is_deleted=false`, [id, role, me.id]);
        break;
      }
    }
    await audit(me.id, `user.${b.action}`, "user", id, { value: b.value ?? null, email: t.email, ...(b.action === "team" ? { from: t.type } : {}) }, ip, device);
    });
    return Response.json({ user: toUser((await loadUserById(id)) as UserRow), users: await listUsers() });
  } catch (e) { return errorResponse(e); }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const me = await requireAdmin();
    const id = parseId((await params).id, "user");
    const target = await loadUserById(id);
    if (!target) throw new HttpError(404, "User not found");
    const t = toUser(target as UserRow);
    if (t.isAdmin) throw new HttpError(400, "An admin cannot be deleted");
    const { ip, device } = await requestMeta();
    await withTransaction(async () => {
      await q(`UPDATE users_master SET is_deleted=true, is_active=false, modified_by=$2::bigint, modified_on=now() WHERE users_master_id=$1::bigint`, [id, me.id]);
      await q(`UPDATE user_sessions SET revoked=true WHERE users_master_id=$1::bigint`, [id]);
      await q(`UPDATE chat_master SET is_deleted=true WHERE users_master_id=$1::bigint`, [id]);
      await audit(me.id, "user.delete", "user", id, { email: t.email }, ip, device);
    });
    return Response.json({ users: await listUsers() });
  } catch (e) { return errorResponse(e); }
}
