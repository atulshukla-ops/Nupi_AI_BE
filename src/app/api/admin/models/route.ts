/** GET /api/admin/models — every model with its prices and access rules. */
import { requireAdmin, errorResponse } from "@/server/auth";
import { listModels } from "@/server/models";
export const runtime = "nodejs";

export async function GET() {
  try {
    await requireAdmin();
    return Response.json({ models: await listModels() });
  } catch (e) { return errorResponse(e); }
}
