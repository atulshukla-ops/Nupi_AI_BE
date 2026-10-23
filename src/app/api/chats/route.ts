import { requireApproved, errorResponse, requestMeta } from "@/lib/server/auth";
import { createChat } from "@/lib/server/repo";
export const runtime = "nodejs";
/** POST { model } */
export async function POST(req: Request) {
  try {
    const me = await requireApproved();
    const { model } = (await req.json()) as { model: string };
    const { ip, device } = await requestMeta();
    return Response.json({ chat: await createChat(me.id, model, ip, device) });
  } catch (e) { return errorResponse(e); }
}
