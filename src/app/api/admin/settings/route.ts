/** PATCH { monthlyCreditUsd?, dailyMessageCap? } */
import { requireAdmin, errorResponse, requestMeta } from "@/lib/server/auth";
import { audit, companySettings, setCompanySetting } from "@/lib/server/repo";
import { withTransaction } from "@/lib/server/db";
import { adminSettings, parseBody } from "@/lib/server/schemas";
export const runtime = "nodejs";
export async function PATCH(req: Request) {
  try {
    const me = await requireAdmin();
    const b = await parseBody(req, adminSettings);
    const { ip, device } = await requestMeta();
    await withTransaction(async () => {
      if (b.monthlyCreditUsd !== undefined) await setCompanySetting("monthly_credit_usd", String(Math.round(b.monthlyCreditUsd)), me.id);
      if (b.dailyMessageCap !== undefined) await setCompanySetting("daily_message_cap", String(Math.round(b.dailyMessageCap)), me.id);
      await audit(me.id, "settings.update", "company", null, b, ip, device);
    });
    return Response.json({ company: await companySettings() });
  } catch (e) { return errorResponse(e); }
}
