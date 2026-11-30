import "server-only";
import { OAuth2Client } from "google-auth-library";

const client = new OAuth2Client();

export interface GoogleIdentity { sub: string; email: string; name: string; picture: string; domain: string }

function audience() {
  const a = process.env.GOOGLE_CLIENT_ID ?? process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  if (!a) throw new Error("GOOGLE_CLIENT_ID is not set");
  return a;
}

/** Verifies a Google ID token's signature, expiry and audience (our client id). */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleIdentity> {
  const ticket = await client.verifyIdToken({ idToken, audience: audience() });
  const p = ticket.getPayload();
  if (!p?.email || !p.email_verified || !p.sub) throw new Error("Google account could not be verified");
  return { sub: p.sub, email: p.email.toLowerCase(), name: p.name ?? "", picture: p.picture ?? "", domain: (p.hd ?? p.email.split("@")[1]).toLowerCase() };
}

interface TokenInfo { aud?: string; sub?: string; email?: string; email_verified?: string | boolean; expires_in?: string | number; error?: string }
interface UserInfo { sub?: string; email?: string; email_verified?: boolean; name?: string; picture?: string; hd?: string }

/**
 * Verifies a Google OAuth access token issued to OUR client (tokeninfo checks
 * the audience, so a token minted for another app is rejected), then reads the
 * verified profile from Google's userinfo endpoint.
 */
export async function verifyGoogleAccessToken(accessToken: string): Promise<GoogleIdentity> {
  const infoRes = await fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(accessToken), { cache: "no-store" });
  const info = (await infoRes.json().catch(() => ({}))) as TokenInfo;
  if (!infoRes.ok || info.error) throw new Error("Google sign-in expired or was rejected. Please try again.");
  if (info.aud !== audience()) throw new Error("Google token was not issued for NUPI AI");
  if (Number(info.expires_in ?? 0) <= 0) throw new Error("Google sign-in expired. Please try again.");

  const uRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
  const u = (await uRes.json().catch(() => ({}))) as UserInfo;
  if (!uRes.ok || !u.email || !u.sub || u.email_verified === false) throw new Error("Google account could not be verified");
  if (info.sub && info.sub !== u.sub) throw new Error("Google account could not be verified");
  return { sub: u.sub, email: u.email.toLowerCase(), name: u.name ?? "", picture: u.picture ?? "", domain: (u.hd ?? u.email.split("@")[1]).toLowerCase() };
}
