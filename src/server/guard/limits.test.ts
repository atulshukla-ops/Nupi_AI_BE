import { test } from "node:test";
import assert from "node:assert/strict";
import { clientIp, createRateLimiter, createSemaphore, originAllowed } from "./limits";

test("rate limit: the first N hits pass, the next is refused with a wait time", () => {
  const rl = createRateLimiter();
  for (let i = 0; i < 10; i++) assert.equal(rl.hit("signin:1.2.3.4", 10, 60_000, 1_000).ok, true);
  const r = rl.hit("signin:1.2.3.4", 10, 60_000, 31_000);
  assert.equal(r.ok, false);
  assert.equal(r.retryAfterSeconds, 30);
});

test("rate limit: the window resets and keys are independent", () => {
  const rl = createRateLimiter();
  assert.equal(rl.hit("a", 1, 1_000, 0).ok, true);
  assert.equal(rl.hit("a", 1, 1_000, 500).ok, false);
  assert.equal(rl.hit("b", 1, 1_000, 500).ok, true);
  assert.equal(rl.hit("a", 1, 1_000, 1_000).ok, true);
});

test("semaphore: only max holders at once, waiters are served in order", async () => {
  const s = createSemaphore(2);
  const r1 = await s.acquire(50), r2 = await s.acquire(50);
  assert.ok(r1 && r2);
  assert.equal(s.active, 2);
  const order: string[] = [];
  const p3 = s.acquire(1_000).then((r) => { order.push("third"); return r; });
  const p4 = s.acquire(1_000).then((r) => { order.push("fourth"); return r; });
  assert.equal(s.queued, 2);
  r1!();
  const r3 = await p3;
  assert.deepEqual(order, ["third"]);
  assert.equal(s.active, 2);
  r2!();
  const r4 = await p4;
  r3!(); r4!();
  assert.equal(s.active, 0);
});

test("semaphore: a waiter gives up after its timeout and leaves the queue", async () => {
  const s = createSemaphore(1);
  const r1 = await s.acquire(10);
  assert.equal(await s.acquire(20), null);
  assert.equal(s.queued, 0);
  r1!();
  assert.equal(s.active, 0);
});

test("semaphore: releasing twice frees one slot, not two", async () => {
  const s = createSemaphore(1);
  const r1 = await s.acquire(10);
  r1!(); r1!();
  assert.equal(s.active, 0);
  const r2 = await s.acquire(10), r3 = await s.acquire(10);
  assert.ok(r2);
  assert.equal(r3, null);
});

test("client address: the entry our own proxy wrote, not what the client claims", () => {
  // The client sent "X-Forwarded-For: 10.0.0.1" hoping to be logged as that; our proxy appended the real address.
  assert.equal(clientIp("10.0.0.1, 203.0.113.9", 1), "203.0.113.9");
  // Two of our proxies in a row (reverse proxy, then the frontend).
  assert.equal(clientIp("10.0.0.1, 203.0.113.9, 172.16.0.5", 2), "203.0.113.9");
});

test("client address: missing, short or malformed headers", () => {
  assert.equal(clientIp(null, 1), null);
  assert.equal(clientIp("", 1), null);
  assert.equal(clientIp("203.0.113.9", 2), "203.0.113.9");
  assert.equal(clientIp("<script>", 1), null);
  assert.equal(clientIp("2001:db8::1", 1), "2001:db8::1");
});

test("origin: our own addresses pass, other sites do not", () => {
  const allowed = ["http://localhost:3000", "https://ai.nupipay.com/"];
  assert.equal(originAllowed("https://ai.nupipay.com", allowed), true);
  assert.equal(originAllowed("HTTP://LOCALHOST:3000", allowed), true);
  assert.equal(originAllowed("https://evil.example", allowed), false);
  assert.equal(originAllowed("https://ai.nupipay.com.evil.example", allowed), false);
  assert.equal(originAllowed("null", allowed), false);
});

test("origin: no Origin header is not a cross-site browser request", () => {
  assert.equal(originAllowed(null, ["http://localhost:3000"]), true);
});
