import { destroySession } from "@/server/auth";
export const runtime = "nodejs";
export async function POST() { await destroySession(false); return Response.json({ ok: true }); }
