/** Everything the client store needs after sign-in, in one round trip. */
import { currentUser, errorResponse } from "@/lib/server/auth";
import { companySettings, listChats, listMessagesForUser, listUsers, monthUsageAll, monthUsageFor, spendSnapshot, typeSettings } from "@/lib/server/repo";
export const runtime = "nodejs";
export async function GET() {
  try {
    const user = await currentUser();
    // Team settings are public (skills, budgets, default model) so the sign-up page can show them;
    // the hidden system prompts go only to admins.
    const publicTypes = async (full: boolean) => {
      const t = await typeSettings();
      if (full) return t;
      for (const k of Object.keys(t) as (keyof typeof t)[]) t[k] = { ...t[k], systemPrompt: "" };
      return t;
    };
    if (!user) return Response.json({ user: null, company: await companySettings(), typeSettings: await publicTypes(false) });
    const admin = user.isAdmin || user.isSubAdmin;
    const approved = user.status === "approved" && user.active;
    const [company, types, chats, messages, usage, users, snap] = await Promise.all([
      companySettings(),
      publicTypes(admin),
      approved ? listChats(user.id) : [],
      approved ? listMessagesForUser(user.id) : [],
      approved ? (admin ? monthUsageAll() : monthUsageFor(user.id)) : [],
      admin ? listUsers() : [],
      approved ? spendSnapshot(user.id, user.type) : null,
    ]);
    return Response.json({ user, company, typeSettings: types, chats, messages, usage, users, todayMessages: snap?.todayMessages ?? 0 });
  } catch (e) { return errorResponse(e); }
}
