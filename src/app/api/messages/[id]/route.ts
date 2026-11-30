import { requireApproved, errorResponse, HttpError } from "@/server/auth";
import { q, one } from "@/server/db";
import { messagePatch, parseBody, parseId } from "@/server/schemas";
import { loadMessage } from "@/server/repo";
export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };
/**
 * GET — one of the person's own messages, with its current text and status.
 * The browser polls this for a reply whose stream it lost (dropped connection,
 * closed tab, page reload) until the status is no longer "streaming".
 */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const me = await requireApproved();
    const id = parseId((await params).id, "message");
    const own = await one(`SELECT 1 FROM chat_messages m JOIN chat_master c ON c.chat_master_id=m.chat_master_id WHERE m.chat_messages_id=$1::bigint AND c.users_master_id=$2::bigint AND m.is_deleted=false AND c.is_deleted=false`, [id, me.id]);
    if (!own) throw new HttpError(404, "Message not found");
    return Response.json({ message: await loadMessage(id) }, { headers: { "cache-control": "no-store" } });
  } catch (e) { return errorResponse(e); }
}

/** PATCH { rating?: "up"|"down"|null } */
export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const me = await requireApproved();
    const id = parseId((await params).id, "message");
    const own = await one(`SELECT 1 FROM chat_messages m JOIN chat_master c ON c.chat_master_id=m.chat_master_id WHERE m.chat_messages_id=$1::bigint AND c.users_master_id=$2::bigint`, [id, me.id]);
    if (!own) throw new HttpError(404, "Message not found");
    const b = await parseBody(req, messagePatch);
    await q(`UPDATE chat_messages SET rating=$2, modified_by=$3::bigint, modified_on=now() WHERE chat_messages_id=$1::bigint`, [id, b.rating === "up" ? 1 : b.rating === "down" ? -1 : null, me.id]);
    return Response.json({ ok: true });
  } catch (e) { return errorResponse(e); }
}
