import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { q, one } from "./db";
import { loadUserById, type UserRow, toUser } from "./repo";
import { HttpError } from "./errors";
import { assertTrustedOrigin, requestIp } from "./guard";
import type { User } from "@/shared/types";

export const COOKIE = "nupi_session";
const DAYS = 14;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function requestMeta() {
  const h = await headers();
  return {
    // The address our own proxy recorded, never a value the client can put in a header.
    ip: await requestIp(),
    device: (h.get("user-agent") ?? "").slice(0, 100) || null,
  };
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const { ip, device } = await requestMeta();
  await q(
    `INSERT INTO user_sessions (users_master_id, token_hash, user_agent, ip, expires_on, created_by, created_on, creator_ip, creator_device)
     VALUES ($1::bigint,$2,$3,$4, now() + ($5::int * interval '1 day'), $1::bigint, now(), $4, $3)`,
    [userId, sha(token), device, ip, DAYS],
  );
  const jar = await cookies();
  jar.set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: DAYS * 86400 });
}

export async function destroySession(all = false) {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    if (all) {
      await q(`UPDATE user_sessions s SET revoked=true, modified_on=now() WHERE users_master_id = (SELECT users_master_id FROM user_sessions WHERE token_hash=$1)`, [sha(token)]);
    } else {
      await q(`UPDATE user_sessions SET revoked=true, modified_on=now() WHERE token_hash=$1`, [sha(token)]);
    }
  }
  jar.delete(COOKIE);
}

/** The signed-in user, or null. Also bumps last_active_on at most once a minute. */
export async function currentUser(): Promise<User | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const s = await one<{ users_master_id: string }>(
    `SELECT users_master_id FROM user_sessions WHERE token_hash=$1 AND revoked=false AND is_deleted=false AND expires_on > now()`,
    [sha(token)],
  );
  if (!s) return null;
  const row = await loadUserById(s.users_master_id);
  if (!row || row.is_deleted) return null;
  void q(`UPDATE users_master SET last_active_on=now() WHERE users_master_id=$1::bigint AND (last_active_on IS NULL OR last_active_on < now() - interval '1 minute')`, [row.users_master_id]).catch(() => {});
  return toUser(row as UserRow);
}

export { HttpError };

export async function requireUser(): Promise<User> {
  await assertTrustedOrigin();
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Not signed in", "unauthenticated");
  return u;
}
/** Approved + switched on. */
export async function requireApproved(): Promise<User> {
  const u = await requireUser();
  if (u.status !== "approved") throw new HttpError(403, "Your account is waiting for approval", "pending");
  if (!u.active) throw new HttpError(403, "Your access has been switched off", "switched-off");
  return u;
}
/** Admin console: admins and sub-admins. */
export async function requireAdmin(): Promise<User> {
  const u = await requireApproved();
  if (!u.isAdmin && !u.isSubAdmin) throw new HttpError(403, "Admin access required", "forbidden");
  return u;
}
/** Only full admins (founders) may change roles. */
export async function requireFullAdmin(): Promise<User> {
  const u = await requireApproved();
  if (!u.isAdmin) throw new HttpError(403, "Only an admin can do that", "forbidden");
  return u;
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return Response.json({ message: e.message, code: e.code }, { status: e.status, headers: e.headers });
  console.error(e);
  return Response.json({ message: e instanceof Error ? e.message : "Server error" }, { status: 500 });
}
