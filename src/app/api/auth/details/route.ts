/** POST { fullName, jobTitle, phone, reason } — completes a pending sign-up. */
import { requireUser, errorResponse, requestMeta } from "@/lib/server/auth";
import { q } from "@/lib/server/db";
import { loadUserById, toUser, type UserRow } from "@/lib/server/repo";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const me = await requireUser();
    const b = (await req.json()) as { fullName?: string; jobTitle?: string; phone?: string; reason?: string };
    const { ip, device } = await requestMeta();
    await q(`UPDATE users_master SET full_name=COALESCE(NULLIF($2,''),full_name), job_title=$3, phone=$4, access_reason=$5, modified_by=$1::bigint, modified_on=now(), modifier_ip=$6, modifier_device=$7 WHERE users_master_id=$1::bigint`,
      [me.id, (b.fullName ?? "").slice(0, 200), (b.jobTitle ?? "").slice(0, 150), (b.phone ?? "").slice(0, 50), (b.reason ?? "").slice(0, 500), ip, device]);
    return Response.json({ user: toUser((await loadUserById(me.id)) as UserRow) });
  } catch (e) { return errorResponse(e); }
}
