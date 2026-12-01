/**
 * PATCH { systemPrompt?, defaultModel?, monthlyBudgetUsd?, budgetUnlimited?, label?, plural?, who?, mascot?, personality?, tagline?, look? }
 * DELETE  removes a team that has nobody in it (full admins only). The Founders team cannot be removed.
 */
import { requireAdmin, requireFullAdmin, errorResponse, requestMeta, HttpError } from "@/server/auth";
import { q, one, withTransaction } from "@/server/db";
import { adminTypePatch, parseBody } from "@/server/schemas";
import { audit, typeSettings } from "@/server/repo";
export const runtime = "nodejs";
export async function PATCH(req: Request, { params }: { params: Promise<{ type: string }> }) {
  try {
    const me = await requireAdmin();
    const { type } = await params;
    const b = await parseBody(req, adminTypePatch);
    const { ip, device } = await requestMeta();
    await withTransaction(async () => {
    // Prompt history: the audit row keeps the text before and after, so any earlier prompt can be restored.
    const before = b.systemPrompt !== undefined ? await q<{ system_prompt: string }>(`SELECT system_prompt FROM user_type_master WHERE type_code=$1 AND is_deleted=false`, [type]) : [];
    if (b.label !== undefined && await one(`SELECT 1 FROM user_type_master WHERE lower(type_name)=lower($1) AND type_code<>$2 AND is_deleted=false`, [b.label, type])) throw new HttpError(400, "Another team already has that name");
    const r = await q(`UPDATE user_type_master SET system_prompt=COALESCE($2,system_prompt),
        default_model_id=COALESCE((SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$3 AND is_deleted=false), default_model_id),
        monthly_budget_usd=COALESCE($4,monthly_budget_usd),
        is_unlimited=CASE WHEN $6::boolean IS NOT NULL THEN $6::boolean WHEN $4::numeric IS NOT NULL THEN false ELSE is_unlimited END, 
        type_name=COALESCE($7,type_name), plural_name=COALESCE($8,plural_name), who=COALESCE($9,who), mascot_name=COALESCE($10,mascot_name),
        personality=COALESCE($11,personality), tagline=COALESCE($12,tagline), look=COALESCE($13,look),
        modified_by=$5::bigint, modified_on=now() WHERE type_code=$1 AND is_deleted=false RETURNING user_type_master_id`,
      [type, b.systemPrompt ?? null, b.defaultModel ?? null, b.monthlyBudgetUsd ?? null, me.id, b.budgetUnlimited ?? null,
       b.label ?? null, b.plural ?? null, b.who ?? null, b.mascot ?? null, b.personality ?? null, b.tagline ?? null, b.look ?? null]);
    if (!r.length) throw new HttpError(404, "Team not found");
    await audit(me.id, "type.update", "user_type", null, { type, fields: Object.keys(b), ...(b.systemPrompt !== undefined && before[0] && before[0].system_prompt !== b.systemPrompt ? { previousSystemPrompt: before[0].system_prompt, newSystemPrompt: b.systemPrompt } : {}) }, ip, device);
    });
    return Response.json({ typeSettings: await typeSettings() });
  } catch (e) { return errorResponse(e); }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ type: string }> }) {
  try {
    const me = await requireFullAdmin();
    const { type } = await params;
    const { ip, device } = await requestMeta();
    await withTransaction(async () => {
      // Lock the team so nobody can join it while it is being removed.
      const team = await one<{ id: string; type_name: string }>(`SELECT user_type_master_id AS id, type_name FROM user_type_master WHERE type_code=$1 AND is_deleted=false FOR UPDATE`, [type]);
      if (!team) throw new HttpError(404, "Team not found");
      if (type === "founder") throw new HttpError(400, "The Founders team cannot be deleted: admins belong to it");
      const people = Number((await one<{ n: string }>(`SELECT count(*) AS n FROM users_master WHERE user_type_master_id=$1::bigint AND is_deleted=false`, [team.id]))!.n);
      if (people > 0) throw new HttpError(400, `${people} ${people === 1 ? "person is" : "people are"} still on this team, counting anyone waiting for approval, rejected or switched off. Move or delete them first`);
      // Soft delete: earlier spending stays in the records under this team. Its skills go with it.
      await q(`UPDATE user_type_master SET is_deleted=true, is_active=false, modified_by=$2::bigint, modified_on=now() WHERE user_type_master_id=$1::bigint`, [team.id, me.id]);
      await q(`UPDATE skill_master SET is_deleted=true, modified_by=$2::bigint, modified_on=now() WHERE user_type_master_id=$1::bigint AND is_deleted=false`, [team.id, me.id]);
      await audit(me.id, "type.delete", "user_type", team.id, { type, name: team.type_name }, ip, device);
    });
    return Response.json({ typeSettings: await typeSettings() });
  } catch (e) { return errorResponse(e); }
}
