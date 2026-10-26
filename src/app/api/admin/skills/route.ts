/** POST { type, name, slug, description, template, icon, enabled } */
import { requireAdmin, errorResponse, requestMeta } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { audit, typeId, typeSettings } from "@/lib/server/repo";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const me = await requireAdmin();
    const b = (await req.json()) as { type: never; name: string; slug: string; description?: string; template: string; icon?: string; enabled?: boolean };
    const { ip, device } = await requestMeta();
    const r = await q<{ skill_master_id: string }>(`INSERT INTO skill_master (user_type_master_id, slug, skill_name, description, prompt_template, icon, is_enabled, sort_order, created_by, created_on, creator_ip, creator_device)
      VALUES ($1::bigint,$2,$3,$4,$5,$6,$7,(SELECT COALESCE(max(sort_order),0)+1 FROM skill_master WHERE user_type_master_id=$1::bigint),$8::bigint,now(),$9,$10) RETURNING skill_master_id`,
      [await typeId(b.type), b.slug.slice(0, 100), b.name.slice(0, 150), (b.description ?? "").slice(0, 500), b.template, b.icon ?? null, b.enabled ?? true, me.id, ip, device]);
    await audit(me.id, "skill.create", "skill", r[0].skill_master_id, { type: b.type, slug: b.slug }, ip, device);
    return Response.json({ typeSettings: await typeSettings() });
  } catch (e) { return errorResponse(e); }
}
