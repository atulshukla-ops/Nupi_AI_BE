import { requireApproved, errorResponse, HttpError } from "@/lib/server/auth";
import { q, withTransaction } from "@/lib/server/db";
import { chatPatch, parseBody, parseId } from "@/lib/server/schemas";
import { loadChat } from "@/lib/server/repo";
export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };
/** PATCH { title?, pinned?, model? } */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const me = await requireApproved();
    const id = parseId((await params).id, "chat");
    if (!(await loadChat(id, me.id))) throw new HttpError(404, "Chat not found");
    const b = await parseBody(req, chatPatch);
    await q(`UPDATE chat_master SET title=COALESCE($3,title), is_pinned=COALESCE($4,is_pinned),
             ai_model_master_id=COALESCE((SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$5 AND is_deleted=false), ai_model_master_id),
             modified_by=$2::bigint, modified_on=now() WHERE chat_master_id=$1::bigint`, [id, me.id, b.title?.slice(0, 300) ?? null, b.pinned ?? null, b.model ?? null]);
    return Response.json({ chat: await loadChat(id, me.id) });
  } catch (e) { return errorResponse(e); }
}
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const me = await requireApproved();
    const id = parseId((await params).id, "chat");
    if (!(await loadChat(id, me.id))) throw new HttpError(404, "Chat not found");
    await withTransaction(async () => {
      await q(`UPDATE chat_master SET is_deleted=true, modified_by=$2::bigint, modified_on=now() WHERE chat_master_id=$1::bigint`, [id, me.id]);
      await q(`UPDATE chat_messages SET is_deleted=true, modified_by=$2::bigint, modified_on=now() WHERE chat_master_id=$1::bigint`, [id, me.id]);
    });
    return Response.json({ ok: true });
  } catch (e) { return errorResponse(e); }
}
