/**
 * One of the person's own memories.
 *   PATCH  { content?, category?, pinned? } — new wording keeps the old version as history
 *   DELETE — stop using it now; it is removed for good 30 days later
 */
import { requireApproved, errorResponse } from "@/server/auth";
import { editMemory, removeMemory } from "@/server/memory/store";
import { memoryPatch, parseBody, parseId } from "@/server/schemas";
export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const me = await requireApproved();
    const id = parseId((await params).id, "memory");
    return Response.json({ memory: await editMemory(me.id, id, await parseBody(req, memoryPatch)) });
  } catch (e) { return errorResponse(e); }
}
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const me = await requireApproved();
    await removeMemory(me.id, parseId((await params).id, "memory"));
    return Response.json({ ok: true });
  } catch (e) { return errorResponse(e); }
}
