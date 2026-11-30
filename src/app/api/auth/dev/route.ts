/**
 * POST { email, name?, type? } — test sign-in without Google.
 *
 * Signs in as anyone by email, so it is off unless ALL of these hold:
 *   - ALLOW_DEV_SIGNIN=1        server-only switch; never set it on a shared or deployed environment
 *   - NEXT_PUBLIC_GOOGLE_SIGNIN=off   (shows the test picker in the UI)
 *   - NODE_ENV is not "production"
 * or when the automated API tests run the server in test mode (src/server/test-mode.ts),
 * which only works against a database whose name ends in "_test".
 */
import { signIn } from "@/server/signin";
import { errorResponse } from "@/server/auth";
import { q } from "@/server/db";
import { devSignIn, parseBody } from "@/server/schemas";
import { rateLimit, requestIp } from "@/server/guard";
import { testMode } from "@/server/test-mode";
export const runtime = "nodejs";
const enabled = () => testMode() || (process.env.ALLOW_DEV_SIGNIN === "1" && process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "off" && process.env.NODE_ENV !== "production");
/** GET — people available in the test picker. */
export async function GET() {
  if (!enabled()) return Response.json({ message: "Test sign-in is disabled" }, { status: 404 });
  try {
    const rows = await q<{ email: string; full_name: string | null; type_code: string | null; approval_status: string; roles: string[] | null }>(
      `SELECT u.email, u.full_name, t.type_code, u.approval_status,
              (SELECT array_agg(r.role_name) FROM user_role_mapping m JOIN role_master r ON r.role_master_id=m.role_master_id WHERE m.users_master_id=u.users_master_id AND m.is_deleted=false) AS roles
       FROM users_master u LEFT JOIN user_type_master t ON t.user_type_master_id=u.user_type_master_id WHERE u.is_deleted=false ORDER BY u.users_master_id LIMIT 30`);
    return Response.json({ users: rows.map((r) => ({ email: r.email, fullName: r.full_name ?? r.email, type: r.type_code ?? "qa", status: r.approval_status, isAdmin: (r.roles ?? []).includes("Admin") })) });
  } catch (e) { return errorResponse(e); }
}
export async function POST(req: Request) {
  if (!enabled()) return Response.json({ message: "Test sign-in is disabled" }, { status: 404 });
  try {
    rateLimit("signIn", (await requestIp()) ?? "unknown");
    const { email, name, type } = await parseBody(req, devSignIn);
    const r = await signIn({ email: email.toLowerCase(), name: name ?? "" }, type ?? null);
    return Response.json(r);
  } catch (e) { return errorResponse(e); }
}
