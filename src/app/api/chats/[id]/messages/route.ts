import { requireApproved, errorResponse, HttpError } from "@/lib/server/auth";
import { deleteMessagesFrom, loadChat, loadMessage } from "@/lib/server/repo";
import { parseId } from "@/lib/server/schemas";
export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };
/**
 * DELETE ?from=<messageId> — soft-deletes that message and everything after it.
 *
 * Messages are created only by POST /api/chat, which stores the user's turn and
 * the reply in one step. Edit and Regenerate also go through POST /api/chat
 * (`replaceFrom`, `regenerate`), so the delete and the new turn cannot race.
 */
export async function DELETE(req: Request, { params }: Ctx) {
  try {
    const me = await requireApproved();
    const id = parseId((await params).id, "chat");
    if (!(await loadChat(id, me.id))) throw new HttpError(404, "Chat not found");
    const from = parseId(new URL(req.url).searchParams.get("from") ?? "", "message");
    const m = await loadMessage(from);
    if (!m || m.chatId !== id) throw new HttpError(404, "Message not found");
    await deleteMessagesFrom(id, from, me.id);
    return Response.json({ ok: true });
  } catch (e) { return errorResponse(e); }
}
