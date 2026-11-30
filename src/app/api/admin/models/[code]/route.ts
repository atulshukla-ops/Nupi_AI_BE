/**
 * PATCH /api/admin/models/{code} — change a model's prices or access.
 * Prices are what every reply is billed at from the next request on; replies
 * already recorded keep the cost they were charged. Logged in the audit trail
 * with the values before and after.
 */
import { requireAdmin, errorResponse, HttpError, requestMeta } from "@/server/auth";
import { withTransaction } from "@/server/db";
import { listModels, updateModel } from "@/server/models";
import { audit } from "@/server/repo";
import { adminModelPatch, parseBody } from "@/server/schemas";
export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    const me = await requireAdmin();
    const { code } = await params;
    const b = await parseBody(req, adminModelPatch);
    const { ip, device } = await requestMeta();
    await withTransaction(async () => {
      const before = (await listModels()).find((m) => m.code === code);
      if (!before) throw new HttpError(404, "Model not found");
      await updateModel(code, b, me.id);
      await audit(me.id, "model.update", "model", before.id, { code, before, changes: b }, ip, device);
    });
    return Response.json({ models: await listModels() });
  } catch (e) { return errorResponse(e); }
}
