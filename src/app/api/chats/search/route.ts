/** GET /api/chats/search?q=text — ids of the person's own chats whose title or messages contain the text. */
import { requireApproved, errorResponse } from "@/server/auth";
import { searchChats } from "@/server/repo";
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const me = await requireApproved();
    const text = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 200);
    if (text.length < 2) return Response.json({ chatIds: [] });
    return Response.json({ chatIds: await searchChats(me.id, text) });
  } catch (e) { return errorResponse(e); }
}
