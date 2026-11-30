/**
 * Builds the pg connection config from DATABASE_URL.
 * sslmode=require|prefer → encrypted connection that accepts the server's own
 * (self-signed) certificate, as our QA server uses. sslmode=verify-full keeps
 * full verification. No sslmode → plain connection (local dev).
 */
export function dbConfig(url: string) {
  const u = new URL(url);
  const mode = u.searchParams.get("sslmode");
  u.searchParams.delete("sslmode");
  const ssl = mode === "verify-full" ? { rejectUnauthorized: true } : mode ? { rejectUnauthorized: false } : undefined;
  return { connectionString: u.toString(), ssl };
}
