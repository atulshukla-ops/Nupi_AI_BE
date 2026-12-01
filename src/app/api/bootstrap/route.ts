/** Everything the client store needs after sign-in, in one round trip. */
import { currentUser, errorResponse } from "@/server/auth";
import { companySettings, listChats, listUsers, monthUsageAll, monthUsageFor, spendSnapshot, typeSettings } from "@/server/repo";
export const runtime = "nodejs";
export async function GET() {
  try {
    const user = await currentUser();
    // The sign-up page shows each team's skills by name, so names, descriptions and icons are public.
    // What a skill or a team actually tells the model (the skill templates and the team prompts) goes only
    // to admins: the server applies templates itself, so no one else's browser ever needs them.
    const publicTypes = async (full: boolean) => {
      const t = await typeSettings();
      if (full) return t;
      for (const k of Object.keys(t) as (keyof typeof t)[]) {
        t[k] = { ...t[k], systemPrompt: "", skills: t[k].skills.filter((s) => s.enabled).map((s) => ({ ...s, template: "" })) };
      }
      return t;
    };
    if (!user) return Response.json({ user: null, company: await companySettings(), typeSettings: await publicTypes(false) });
    const approved = user.status === "approved" && user.active;
    const admin = approved && (user.isAdmin || user.isSubAdmin);
    const [company, types, chats, usage, users, snap] = await Promise.all([
      companySettings(),
      publicTypes(admin),
      approved ? listChats(user.id) : [],
      approved ? (admin ? monthUsageAll() : monthUsageFor(user.id)) : [],
      admin ? listUsers() : [],
      approved ? spendSnapshot(user.id, user.type) : null,
    ]);
    return Response.json({ user, company, typeSettings: types, chats, usage, users, todayMessages: snap?.todayMessages ?? 0 });
  } catch (e) { return errorResponse(e); }
}
