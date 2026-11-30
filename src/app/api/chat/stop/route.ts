/**
 * POST /api/chat/stop { messageId } — stop a reply that is being written.
 * This is the only way to end a reply early: closing the tab or losing the
 * connection leaves it running. What was written so far is kept and charged.
 *
 * `stopped: false` means this server is not writing that reply (it already
 * finished, or the server restarted); the caller should just reload the message.
 */
import { requireApproved, errorResponse } from "@/server/auth";
import { stopGeneration } from "@/server/guard";
import { chatStop, parseBody } from "@/server/schemas";
export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const me = await requireApproved();
    const { messageId } = await parseBody(req, chatStop);
    return Response.json({ stopped: stopGeneration(messageId, me.id) });
  } catch (e) { return errorResponse(e); }
}
