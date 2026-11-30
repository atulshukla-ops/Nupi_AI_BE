/**
 * POST /api/admin/memory/run — read chats for memories now instead of waiting
 * for the worker's next pass. Returns counts only: admins never see memory contents.
 */
import { requireAdmin, errorResponse, requestMeta } from "@/server/auth";
import { assertTrustedOrigin } from "@/server/guard";
import { extractPending } from "@/server/memory/extract";
import { audit } from "@/server/repo";
export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST() {
  try {
    await assertTrustedOrigin();
    const me = await requireAdmin();
    const report = await extractPending({ idleMinutes: 0, limit: 20 });
    const { ip, device } = await requestMeta();
    await audit(me.id, "memory.run", "memory", null, report, ip, device);
    return Response.json(report);
  } catch (e) { return errorResponse(e); }
}
