import { destroySession, errorResponse } from "@/server/auth";
import { assertTrustedOrigin } from "@/server/guard";
export const runtime = "nodejs";
export async function POST() {
  try { await assertTrustedOrigin(); await destroySession(true); return Response.json({ ok: true }); }
  catch (e) { return errorResponse(e); }
}
