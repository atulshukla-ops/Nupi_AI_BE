/**
 * The signed-in person's own memories. Nobody else, admins included, can read them through the API.
 *   GET    — the list, in the order it is used
 *   POST   — add one by hand { category, content, pinned? }
 *   DELETE — forget everything
 */
import { requireApproved, errorResponse } from "@/server/auth";
import { assertTrustedOrigin } from "@/server/guard";
import { addMemory, listMemories, removeAllMemories } from "@/server/memory/store";
import { memoryCreate, parseBody } from "@/server/schemas";
export const runtime = "nodejs";

export async function GET() {
  try {
    const me = await requireApproved();
    return Response.json({ memories: await listMemories(me.id), enabled: me.memoryEnabled ?? true });
  } catch (e) { return errorResponse(e); }
}
export async function POST(req: Request) {
  try {
    const me = await requireApproved();
    return Response.json({ memory: await addMemory(me.id, await parseBody(req, memoryCreate)) });
  } catch (e) { return errorResponse(e); }
}
export async function DELETE() {
  try {
    await assertTrustedOrigin();
    const me = await requireApproved();
    return Response.json({ removed: await removeAllMemories(me.id) });
  } catch (e) { return errorResponse(e); }
}
