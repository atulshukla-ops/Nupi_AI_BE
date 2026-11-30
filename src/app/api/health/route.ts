/** GET /api/health — is the backend up and can it reach the database? Used by the frontend, deploys and monitoring. */
import { one } from "@/server/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await one(`SELECT 1`);
    return Response.json({ ok: true });
  } catch {
    // No detail in the body: this route needs no sign-in.
    return Response.json({ ok: false }, { status: 503 });
  }
}
