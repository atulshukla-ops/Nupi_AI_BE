/**
 * Builds the pg connection config from DATABASE_URL.
 * sslmode=require|prefer → encrypted connection that accepts the server's own
 * (self-signed) certificate, as our QA server uses. sslmode=verify-full keeps
 * full verification. No sslmode → plain connection (local dev).
 *
 * DATABASE_CA_CERT (a PEM certificate, or a path to one) always turns full
 * verification on against that authority. Use it in production: without
 * verification the connection is encrypted but the server is not proven to be
 * yours, so it can be intercepted.
 */
import { existsSync, readFileSync } from "node:fs";

let warned = false;
export function dbConfig(url: string) {
  const u = new URL(url);
  const mode = u.searchParams.get("sslmode");
  u.searchParams.delete("sslmode");
  const caSetting = process.env.DATABASE_CA_CERT?.trim();
  const ca = caSetting ? (caSetting.includes("BEGIN CERTIFICATE") ? caSetting.replace(/\\n/g, "\n") : existsSync(caSetting) ? readFileSync(caSetting, "utf8") : undefined) : undefined;
  if (caSetting && !ca) throw new Error("DATABASE_CA_CERT is set but is neither a certificate nor a readable file");
  const ssl = ca ? { ca, rejectUnauthorized: true } : mode === "verify-full" ? { rejectUnauthorized: true } : mode ? { rejectUnauthorized: false } : undefined;
  if (ssl && !ssl.rejectUnauthorized && process.env.NODE_ENV === "production" && !warned) { warned = true; console.warn("Database TLS is not verifying the server certificate. Set DATABASE_CA_CERT or sslmode=verify-full."); }
  return { connectionString: u.toString(), ssl };
}
