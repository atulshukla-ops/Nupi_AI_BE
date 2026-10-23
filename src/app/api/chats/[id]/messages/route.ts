import { requireApproved, errorResponse, HttpError } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { insertMessage, loadChat, loadMessage } from "@/lib/server/repo";
export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };
/** POST { content, skillId?, attachments?: [{name,size,mime}] } — stores the user's turn. */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const me = await requireApproved();
    const { id } = await params;
    if (!(await loadChat(id, me.id))) throw new HttpError(404, "Chat not found");
    const b = (await req.json()) as { content: string; skillId?: string; attachments?: { name: string; size: number; mime: string }[] };
    const message = await insertMessage({ chatId: id, userId: me.id, role: "user", content: b.content ?? "", skillId: b.skillId ?? null, attachments: b.attachments });
    return Response.json({ message });
  } catch (e) { return errorResponse(e); }
}
/** DELETE ?from=<messageId> — soft-deletes that message and everything after it (edit / regenerate). */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const me = await requireApproved();
    const { id } = await params;
    if (!(await loadChat(id, me.id))) throw new HttpError(404, "Chat not found");
    const from = new URL(req.url).searchParams.get("from");
    const m = from ? await loadMessage(from) : null;
    if (!m || m.chatId !== id) throw new HttpError(404, "Message not found");
    await q(`UPDATE chat_messages SET is_deleted=true, modified_by=$3::bigint, modified_on=now() WHERE chat_master_id=$1::bigint AND is_deleted=false AND (created_on, chat_messages_id) >= ((SELECT created_on FROM chat_messages WHERE chat_messages_id=$2::bigint), $2::bigint)`, [id, from, me.id]);
    return Response.json({ ok: true });
  } catch (e) { return errorResponse(e); }
}
