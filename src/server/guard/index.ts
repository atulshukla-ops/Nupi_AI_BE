import "server-only";
/**
 * Request protection used by the routes: rate limits, the limit on replies
 * being written at once, the cross-site check, the client address, and the
 * registry that lets a Stop request reach a reply in progress.
 *
 * All of this state is per process (see limits.ts).
 */
import { headers } from "next/headers";
import { HttpError } from "../errors";
import { clientIp, createRateLimiter, createSemaphore, originAllowed } from "./limits";

const int = (v: string | undefined, fallback: number, min = 1) => { const n = Number(v); return Number.isInteger(n) && n >= min ? n : fallback; };

// ---------- rate limits ----------
const limiter = createRateLimiter();
export const LIMITS = {
  /** Sign-in attempts per address. */
  signIn: { limit: 10, windowMs: 60_000 },
  /** Messages per person. The daily cap and budgets still apply on top. */
  chat: { limit: 20, windowMs: 60_000 },
  /** File uploads per person. */
  upload: { limit: 30, windowMs: 60 * 60_000 },
} as const;

export function rateLimit(kind: keyof typeof LIMITS, who: string) {
  const { limit, windowMs } = LIMITS[kind];
  const r = limiter.hit(`${kind}:${who}`, limit, windowMs);
  if (!r.ok) throw new HttpError(429, `Too many requests. Try again in ${r.retryAfterSeconds} seconds.`, "rate-limited", { "retry-after": String(r.retryAfterSeconds) });
}

// ---------- replies being written at once ----------
const generations = createSemaphore(int(process.env.MAX_CONCURRENT_GENERATIONS, 8));
const QUEUE_WAIT_MS = 20_000;

/** Waits briefly for a free slot. Returns the function that frees it; call it exactly when the reply is finished. */
export async function generationSlot(): Promise<() => void> {
  const release = await generations.acquire(QUEUE_WAIT_MS);
  if (!release) throw new HttpError(503, "NUPI AI is busy right now. Try again in a few seconds.", "busy", { "retry-after": "5" });
  return release;
}

// ---------- stopping a reply ----------
const running = new Map<string, { userId: string; abort: AbortController }>();
export function trackGeneration(messageId: string, userId: string, abort: AbortController) { running.set(messageId, { userId, abort }); }
export function untrackGeneration(messageId: string) { running.delete(messageId); }
/** Stops the person's own reply if this process is writing it. */
export function stopGeneration(messageId: string, userId: string): boolean {
  const g = running.get(messageId);
  if (!g || g.userId !== userId) return false;
  g.abort.abort();
  return true;
}

// ---------- request origin and address ----------
/** The web addresses this API is used from (the frontend). Comma separated in ALLOWED_ORIGINS. */
const allowedOrigins = () => (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000").split(",").map((s) => s.trim()).filter(Boolean);

/** Refuses a request another website started with the person's cookie. Called for every signed-in request and every request with a body. */
export async function assertTrustedOrigin() {
  const origin = (await headers()).get("origin");
  if (!originAllowed(origin, allowedOrigins())) throw new HttpError(403, "This request did not come from NUPI AI", "bad-origin");
}

/** How many of our own proxies sit in front of this service (the frontend counts as one). */
const trustedHops = () => int(process.env.TRUSTED_PROXY_HOPS, 1);
export async function requestIp(): Promise<string | null> {
  return clientIp((await headers()).get("x-forwarded-for"), trustedHops());
}
