/** PATCH { systemPrompt?, defaultModel?, monthlyBudgetUsd? } */
import { requireAdmin, errorResponse, requestMeta, HttpError } from "@/lib/server/auth";
import { q, withTransaction } from "@/lib/server/db";
import { adminTypePatch, parseBody } from "@/lib/server/schemas";
import { audit, typeSettings } from "@/lib/server/repo";
export const runtime = "nodejs";
export async function PATCH(req: Request, { params }: { params: Promise<{ type: string }> }) {
  try {
    const me = await requireAdmin();
    const { type } = await params;
    const b = await parseBody(req, adminTypePatch);
    const { ip, device } = await requestMeta();
    await withTransaction(async () => {
    const r = await q(`UPDATE user_type_master SET system_prompt=COALESCE($2,system_prompt),
        default_model_id=COALESCE((SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$3 AND is_deleted=false), default_model_id),
        monthly_budget_usd=COALESCE($4,monthly_budget_usd), modified_by=$5::bigint, modified_on=now() WHERE type_code=$1 RETURNING user_type_master_id`,
      [type, b.systemPrompt ?? null, b.defaultModel ?? null, b.monthlyBudgetUsd ?? null, me.id]);
    if (!r.length) throw new HttpError(404, "Team not found");
    await audit(me.id, "type.update", "user_type", null, { type, fields: Object.keys(b) }, ip, device);
    });
    return Response.json({ typeSettings: await typeSettings() });
  } catch (e) { return errorResponse(e); }
}
