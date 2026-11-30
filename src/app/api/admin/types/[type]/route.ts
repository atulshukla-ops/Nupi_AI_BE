/** PATCH { systemPrompt?, defaultModel?, monthlyBudgetUsd? } */
import { requireAdmin, errorResponse, requestMeta, HttpError } from "@/server/auth";
import { q, withTransaction } from "@/server/db";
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
    const before = b.systemPrompt !== undefined ? await q<{ system_prompt: string }>(`SELECT system_prompt FROM user_type_master WHERE type_code=$1`, [type]) : [];
    const r = await q(`UPDATE user_type_master SET system_prompt=COALESCE($2,system_prompt),
        default_model_id=COALESCE((SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$3 AND is_deleted=false), default_model_id),
        monthly_budget_usd=COALESCE($4,monthly_budget_usd),
        is_unlimited=CASE WHEN $6::boolean IS NOT NULL THEN $6::boolean WHEN $4::numeric IS NOT NULL THEN false ELSE is_unlimited END, modified_by=$5::bigint, modified_on=now() WHERE type_code=$1 RETURNING user_type_master_id`,
      [type, b.systemPrompt ?? null, b.defaultModel ?? null, b.monthlyBudgetUsd ?? null, me.id, b.budgetUnlimited ?? null]);
    if (!r.length) throw new HttpError(404, "Team not found");
    await audit(me.id, "type.update", "user_type", null, { type, fields: Object.keys(b), ...(b.systemPrompt !== undefined && before[0] && before[0].system_prompt !== b.systemPrompt ? { previousSystemPrompt: before[0].system_prompt, newSystemPrompt: b.systemPrompt } : {}) }, ip, device);
    });
    return Response.json({ typeSettings: await typeSettings() });
  } catch (e) { return errorResponse(e); }
}
