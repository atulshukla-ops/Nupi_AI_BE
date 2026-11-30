import { requireAdmin, errorResponse } from "@/server/auth";
import { listUsers, monthUsageAll } from "@/server/repo";
export const runtime = "nodejs";
export async function GET() {
  try { await requireAdmin(); return Response.json({ users: await listUsers(), usage: await monthUsageAll() }); } catch (e) { return errorResponse(e); }
}
