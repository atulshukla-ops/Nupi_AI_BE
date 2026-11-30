import { requireAdmin, errorResponse, requestMeta } from "@/lib/server/auth";
import { q, withTransaction } from "@/lib/server/db";
import { parseBody, parseId, skillPatch } from "@/lib/server/schemas";
import { audit, typeSettings } from "@/lib/server/repo";
export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };
/** PATCH { name?, slug?, description?, template?, icon?, enabled? } */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const me = await requireAdmin();
    const id = parseId((await params).id, "skill");
    const b = await parseBody(req, skillPatch);
    const { ip, device } = await requestMeta();
    await withTransaction(async () => {
    await q(`UPDATE skill_master SET skill_name=COALESCE($2,skill_name), slug=COALESCE($3,slug), description=COALESCE($4,description), prompt_template=COALESCE($5,prompt_template), icon=COALESCE($6,icon), is_enabled=COALESCE($7,is_enabled), modified_by=$8::bigint, modified_on=now() WHERE skill_master_id=$1::bigint`,
      [id, b.name ?? null, b.slug ?? null, b.description ?? null, b.template ?? null, b.icon ?? null, b.enabled ?? null, me.id]);
    await audit(me.id, "skill.update", "skill", id, Object.keys(b), ip, device);
    });
    return Response.json({ typeSettings: await typeSettings() });
  } catch (e) { return errorResponse(e); }
}
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const me = await requireAdmin();
    const id = parseId((await params).id, "skill");
    const { ip, device } = await requestMeta();
    await withTransaction(async () => {
      await q(`UPDATE skill_master SET is_deleted=true, modified_by=$2::bigint, modified_on=now() WHERE skill_master_id=$1::bigint`, [id, me.id]);
      await audit(me.id, "skill.delete", "skill", id, null, ip, device);
    });
    return Response.json({ typeSettings: await typeSettings() });
  } catch (e) { return errorResponse(e); }
}
