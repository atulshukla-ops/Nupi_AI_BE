import { currentUser, requireUser, errorResponse } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { loadUserById, toUser, type UserRow } from "@/lib/server/repo";
export const runtime = "nodejs";
export async function GET() {
  try { return Response.json({ user: await currentUser() }); } catch (e) { return errorResponse(e); }
}
/** PATCH { personalInstructions?, tourDone? } */
export async function PATCH(req: Request) {
  try {
    const me = await requireUser();
    const b = (await req.json()) as { personalInstructions?: string; tourDone?: boolean };
    await q(`UPDATE users_master SET personal_instructions=COALESCE($2,personal_instructions), tour_done=COALESCE($3,tour_done), modified_by=$1::bigint, modified_on=now() WHERE users_master_id=$1::bigint`,
      [me.id, b.personalInstructions?.slice(0, 4000) ?? null, b.tourDone ?? null]);
    return Response.json({ user: toUser((await loadUserById(me.id)) as UserRow) });
  } catch (e) { return errorResponse(e); }
}
