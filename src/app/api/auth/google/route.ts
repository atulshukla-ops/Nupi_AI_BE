/** POST { accessToken | credential, type? } — verifies the Google token and signs in. */
import { verifyGoogleAccessToken, verifyGoogleIdToken } from "@/lib/server/google";
import { signIn } from "@/lib/server/signin";
import { errorResponse } from "@/lib/server/auth";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const { accessToken, credential, type } = (await req.json()) as { accessToken?: string; credential?: string; type?: string };
    if (!accessToken && !credential) return Response.json({ message: "Missing Google token" }, { status: 400 });
    let g;
    try {
      g = accessToken ? await verifyGoogleAccessToken(accessToken) : await verifyGoogleIdToken(credential!);
    } catch (e) { return Response.json({ message: e instanceof Error ? e.message : "Sign-in failed" }, { status: 401 }); }
    const r = await signIn({ email: g.email, name: g.name, picture: g.picture, sub: g.sub }, (type as never) ?? null);
    return Response.json(r);
  } catch (e) { return errorResponse(e); }
}
