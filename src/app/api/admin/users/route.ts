import { requireAdmin, errorResponse } from "@/lib/server/auth";
import { listUsers, monthUsageAll } from "@/lib/server/repo";
export const runtime = "nodejs";
export async function GET() {
  try { await requireAdmin(); return Response.json({ users: await listUsers(), usage: await monthUsageAll() }); } catch (e) { return errorResponse(e); }
}
