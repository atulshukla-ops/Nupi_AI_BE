/**
 * DELETE /api/files/{id} — deletes the person's file everywhere: every
 * message's link to it, the stored bytes and the Anthropic copy. Messages that
 * used it stay, and tell the model the file has been deleted.
 */
import { requireApproved, errorResponse } from "@/lib/server/auth";
import { removeFile } from "@/lib/server/files/service";
import { parseId } from "@/lib/server/schemas";
export const runtime = "nodejs";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const me = await requireApproved();
    await removeFile(me.id, parseId((await params).id, "file"));
    return Response.json({ ok: true });
  } catch (e) { return errorResponse(e); }
}
