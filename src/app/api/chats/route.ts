import { requireApproved, errorResponse, requestMeta } from "@/server/auth";
import { createChat } from "@/server/repo";
import { chatCreate, parseBody } from "@/server/schemas";
export const runtime = "nodejs";
/** POST { model, temporary? } — a temporary chat neither uses nor creates memories. */
export async function POST(req: Request) {
  try {
    const me = await requireApproved();
    const { model, temporary } = await parseBody(req, chatCreate);
    const { ip, device } = await requestMeta();
    return Response.json({ chat: await createChat(me.id, model, ip, device, temporary ?? false) });
  } catch (e) { return errorResponse(e); }
}
