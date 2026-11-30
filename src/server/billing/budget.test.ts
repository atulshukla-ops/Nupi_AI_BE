import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateReservationUsd, MAX_IN_FLIGHT_PER_USER, refuse, type BudgetState } from "./budget";

const ok: BudgetState = {
  creditsPaused: false,
  user: { amountUsd: 10, unlimited: false },
  team: { amountUsd: 50, unlimited: false },
  companyUsd: 200,
  spent: { userUsd: 1, teamUsd: 5, companyUsd: 20 },
  dailyMessageCap: 150,
  todayMessages: 3,
  addsMessage: true,
  inFlight: 0,
};
const with_ = (patch: Partial<BudgetState>): BudgetState => ({ ...ok, ...patch });

test("a request inside every limit goes ahead", () => {
  assert.equal(refuse(ok), null);
});

test("paused credits stop spending first", () => {
  assert.equal(refuse(with_({ creditsPaused: true, spent: { userUsd: 99, teamUsd: 99, companyUsd: 999 } }))?.code, "paused");
});

test("zero means zero: a person with no credit cannot spend", () => {
  const r = refuse(with_({ user: { amountUsd: 0, unlimited: false }, spent: { userUsd: 0, teamUsd: 0, companyUsd: 0 } }));
  assert.equal(r?.code, "user-credit");
  assert.equal(r?.status, 402);
});

test("zero means zero: a team with no budget cannot spend", () => {
  assert.equal(refuse(with_({ team: { amountUsd: 0, unlimited: false }, spent: { userUsd: 0, teamUsd: 0, companyUsd: 0 } }))?.code, "team-budget");
});

test("unlimited is explicit and skips only that level", () => {
  const s = with_({ user: { amountUsd: 0, unlimited: true }, team: { amountUsd: 0, unlimited: true }, spent: { userUsd: 500, teamUsd: 500, companyUsd: 20 } });
  assert.equal(refuse(s), null);
  assert.equal(refuse({ ...s, spent: { userUsd: 500, teamUsd: 500, companyUsd: 200 } })?.code, "company-credit");
});

test("reaching a limit exactly stops the next request", () => {
  assert.equal(refuse(with_({ spent: { userUsd: 10, teamUsd: 5, companyUsd: 20 } }))?.code, "user-credit");
  assert.equal(refuse(with_({ spent: { userUsd: 1, teamUsd: 50, companyUsd: 20 } }))?.code, "team-budget");
  assert.equal(refuse(with_({ spent: { userUsd: 1, teamUsd: 5, companyUsd: 200 } }))?.code, "company-credit");
});

test("money held for a reply in progress counts as spent", () => {
  // $9.98 really spent + $0.03 reserved by a parallel request = over the $10 credit.
  assert.equal(refuse(with_({ spent: { userUsd: 9.98 + 0.03, teamUsd: 5, companyUsd: 20 } }))?.code, "user-credit");
});

test("the daily cap counts sends, not regenerates", () => {
  assert.equal(refuse(with_({ todayMessages: 150 }))?.code, "daily-cap");
  assert.equal(refuse(with_({ todayMessages: 149 })), null);
  assert.equal(refuse(with_({ todayMessages: 150, addsMessage: false })), null);
});

test("a person can have only a few replies in progress", () => {
  assert.equal(refuse(with_({ inFlight: MAX_IN_FLIGHT_PER_USER - 1 })), null);
  const r = refuse(with_({ inFlight: MAX_IN_FLIGHT_PER_USER }));
  assert.equal(r?.code, "busy");
  assert.equal(r?.status, 429);
});

test("the reservation estimate is the last prompt plus the new text plus a typical reply", () => {
  const e = estimateReservationUsd({ lastPromptTokens: 10_000, newChars: 2_000, inputPrice: 2, outputPrice: 10 });
  assert.equal(e.promptTokens, 11_000);
  assert.ok(Math.abs(e.usd - (11_000 * 2 + 4_000 * 10) / 1_000_000) < 1e-12);
});

test("a first message still reserves something", () => {
  assert.ok(estimateReservationUsd({ lastPromptTokens: 0, newChars: 0, inputPrice: 2, outputPrice: 10 }).usd > 0);
});
