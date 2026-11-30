import { requireApproved, errorResponse, requestMeta } from "@/lib/server/auth";
import { createChat } from "@/lib/server/repo";
import { chatCreate, parseBody } from "@/lib/server/schemas";
export const runtime = "nodejs";
/** POST { model } */
export async function POST(req: Request) {
  try {
    const me = await requireApproved();
    const { model } = await parseBody(req, chatCreate);
    const { ip, device } = await requestMeta();
    return Response.json({ chat: await createChat(me.id, model, ip, device) });
  } catch (e) { return errorResponse(e); }
}
