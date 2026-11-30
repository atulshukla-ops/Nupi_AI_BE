/** POST { accessToken | credential, type? } — verifies the Google token and signs in. */
import { verifyGoogleAccessToken, verifyGoogleIdToken } from "@/server/google";
import { signIn } from "@/server/signin";
import { errorResponse } from "@/server/auth";
import { googleSignIn, parseBody } from "@/server/schemas";
import { rateLimit, requestIp } from "@/server/guard";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    rateLimit("signIn", (await requestIp()) ?? "unknown");
    const { accessToken, credential, type } = await parseBody(req, googleSignIn);
    let g;
    try {
      g = accessToken ? await verifyGoogleAccessToken(accessToken) : await verifyGoogleIdToken(credential!);
    } catch (e) { return Response.json({ message: e instanceof Error ? e.message : "Sign-in failed" }, { status: 401 }); }
    const r = await signIn({ email: g.email, name: g.name, picture: g.picture, sub: g.sub }, type ?? null);
    return Response.json(r);
  } catch (e) { return errorResponse(e); }
}
