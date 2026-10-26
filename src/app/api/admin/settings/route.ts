/** PATCH { monthlyCreditUsd?, dailyMessageCap? } */
import { requireAdmin, errorResponse, requestMeta } from "@/lib/server/auth";
import { audit, companySettings, setCompanySetting } from "@/lib/server/repo";
export const runtime = "nodejs";
export async function PATCH(req: Request) {
  try {
    const me = await requireAdmin();
    const b = (await req.json()) as { monthlyCreditUsd?: number; dailyMessageCap?: number };
    const { ip, device } = await requestMeta();
    if (b.monthlyCreditUsd !== undefined) await setCompanySetting("monthly_credit_usd", String(Math.max(0, Math.round(b.monthlyCreditUsd))), me.id);
    if (b.dailyMessageCap !== undefined) await setCompanySetting("daily_message_cap", String(Math.max(1, Math.round(b.dailyMessageCap))), me.id);
    await audit(me.id, "settings.update", "company", null, b, ip, device);
    return Response.json({ company: await companySettings() });
  } catch (e) { return errorResponse(e); }
}
