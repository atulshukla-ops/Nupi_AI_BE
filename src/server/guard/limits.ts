/**
 * Small protective mechanisms. Pure: no database, no network, no clock of
 * their own (time is passed in), so they can be unit tested (see limits.test.ts).
 *
 * The limiter and the semaphore keep their state in this process. That is
 * correct while one web process serves the API; with several, each process
 * would count separately and these need a shared store.
 */

// ---------- rate limiting ----------
export interface RateDecision { ok: boolean; retryAfterSeconds: number }

/** Fixed window: at most `limit` hits per `windowMs` for each key. */
export function createRateLimiter() {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return {
    hit(key: string, limit: number, windowMs: number, now = Date.now()): RateDecision {
      if (hits.size > 20_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      const cur = hits.get(key);
      if (!cur || cur.resetAt <= now) { hits.set(key, { count: 1, resetAt: now + windowMs }); return { ok: true, retryAfterSeconds: 0 }; }
      if (cur.count >= limit) return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((cur.resetAt - now) / 1000)) };
      cur.count++;
      return { ok: true, retryAfterSeconds: 0 };
    },
  };
}

// ---------- concurrency ----------
/**
 * At most `max` holders at once; the rest wait in order, up to their own
 * timeout. Used so a burst of messages queues briefly here instead of all
 * hitting the model provider's organisation-wide rate limit together.
 */
export function createSemaphore(max: number) {
  let active = 0;
  const waiting: { grant: (release: () => void) => void; timer: ReturnType<typeof setTimeout> }[] = [];
  const release = () => {
    const next = waiting.shift();
    if (next) { clearTimeout(next.timer); next.grant(once(release)); } else active--;
  };
  return {
    /** Resolves with a release function, or null if no slot became free in time. */
    acquire(timeoutMs: number): Promise<(() => void) | null> {
      if (active < max) { active++; return Promise.resolve(once(release)); }
      return new Promise((resolve) => {
        const entry = { grant: resolve as (r: () => void) => void, timer: setTimeout(() => { waiting.splice(waiting.indexOf(entry), 1); resolve(null); }, timeoutMs) };
        waiting.push(entry);
      });
    },
    get active() { return active; },
    get queued() { return waiting.length; },
  };
}
/** A release function may be called from several places (finally blocks); only the first call counts. */
function once(fn: () => void) { let done = false; return () => { if (!done) { done = true; fn(); } }; }

// ---------- client address ----------
/**
 * The client's address from X-Forwarded-For. Every proxy appends the address
 * it received the request from, so only the last `trustedHops` entries were
 * written by our own proxies; anything before them was sent by the client and
 * can be forged. With 1 trusted proxy the client is the last entry, with 2 the
 * second to last, and so on.
 */
export function clientIp(forwardedFor: string | null, trustedHops: number): string | null {
  const parts = (forwardedFor ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length || trustedHops < 1) return null;
  const ip = parts[Math.max(0, parts.length - trustedHops)];
  return /^[0-9a-fA-F:.]{3,45}$/.test(ip) ? ip : null;
}

// ---------- cross-site requests ----------
/**
 * Browsers attach an Origin header to every cross-site request and to every
 * same-site POST/PATCH/DELETE. A request that names an origin we do not serve
 * was started by another website using the person's cookie, and is refused.
 * No Origin header means it was not a cross-site browser request.
 */
export function originAllowed(origin: string | null, allowed: readonly string[]): boolean {
  if (!origin) return true;
  const norm = (o: string) => o.trim().toLowerCase().replace(/\/+$/, "");
  return allowed.map(norm).includes(norm(origin));
}
