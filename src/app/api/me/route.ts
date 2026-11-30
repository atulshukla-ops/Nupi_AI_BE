import { currentUser, requireUser, errorResponse } from "@/server/auth";
import { q } from "@/server/db";
import { loadUserById, toUser, type UserRow } from "@/server/repo";
import { mePatch, parseBody } from "@/server/schemas";
export const runtime = "nodejs";
export async function GET() {
  try { return Response.json({ user: await currentUser() }); } catch (e) { return errorResponse(e); }
}
/** PATCH { personalInstructions?, tourDone?, memoryEnabled? } */
export async function PATCH(req: Request) {
  try {
    const me = await requireUser();
    const b = await parseBody(req, mePatch);
    await q(`UPDATE users_master SET personal_instructions=COALESCE($2,personal_instructions), tour_done=COALESCE($3,tour_done), memory_enabled=COALESCE($4,memory_enabled), modified_by=$1::bigint, modified_on=now() WHERE users_master_id=$1::bigint`,
      [me.id, b.personalInstructions ?? null, b.tourDone ?? null, b.memoryEnabled ?? null]);
    return Response.json({ user: toUser((await loadUserById(me.id)) as UserRow) });
  } catch (e) { return errorResponse(e); }
}
