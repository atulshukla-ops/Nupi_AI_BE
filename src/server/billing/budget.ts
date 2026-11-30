/**
 * Budget rules. Pure: no database, no network (see budget.test.ts).
 *
 * Spend figures passed in already include open reservations (money held for
 * replies still being written), so two requests sent at the same moment see
 * each other.
 */

export interface Limit {
  /** USD for the period. 0 means no spending at all. */
  amountUsd: number;
  /** Explicit "no limit". Never inferred from a zero amount. */
  unlimited: boolean;
}

export interface BudgetState {
  creditsPaused: boolean;
  user: Limit;
  team: Limit;
  /** The company credit is always a real number. */
  companyUsd: number;
  /** Spent this period, open reservations included. */
  spent: { userUsd: number; teamUsd: number; companyUsd: number };
  dailyMessageCap: number;
  /** User messages sent today, before this one. */
  todayMessages: number;
  /** Does this request add a user message (a send) or not (a regenerate)? */
  addsMessage: boolean;
  /** Replies this person has in progress right now. */
  inFlight: number;
}

export const MAX_IN_FLIGHT_PER_USER = 2;

export type Refusal =
  | { status: 402; code: "paused" | "user-credit" | "team-budget" | "company-credit"; message: string }
  | { status: 429; code: "daily-cap" | "busy"; message: string };

const used = (spent: number, l: Limit) => !l.unlimited && spent >= l.amountUsd;
const usd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** Returns why the request must be refused, or null when it may go ahead. Checks run from most personal to most general. */
export function refuse(s: BudgetState): Refusal | null {
  if (s.creditsPaused) return { status: 402, code: "paused", message: "Your credits are paused by an admin. Your chats are safe; ask an admin to resume." };
  if (used(s.spent.userUsd, s.user)) return { status: 402, code: "user-credit", message: s.user.amountUsd > 0 ? `You have used your ${usd(s.user.amountUsd)} credit for this month. Ask an admin for more.` : "You have no credit assigned yet. Ask an admin to set your monthly credit." };
  if (used(s.spent.teamUsd, s.team)) return { status: 402, code: "team-budget", message: s.team.amountUsd > 0 ? "Your team's monthly budget is used up. Ask an admin to reallocate." : "Your team has no budget assigned yet. Ask an admin to set one." };
  if (s.spent.companyUsd >= s.companyUsd) return { status: 402, code: "company-credit", message: "The company's monthly credit is used up." };
  if (s.todayMessages + (s.addsMessage ? 1 : 0) > s.dailyMessageCap) return { status: 429, code: "daily-cap", message: `You've reached today's limit of ${s.dailyMessageCap} messages. It resets at midnight.` };
  if (s.inFlight >= MAX_IN_FLIGHT_PER_USER) return { status: 429, code: "busy", message: "You already have replies being written. Wait for one to finish, then send again." };
  return null;
}

/** Output tokens assumed for a reply that has not been written yet. */
export const ASSUMED_OUTPUT_TOKENS = 4_000;

/**
 * What to hold for a request before it runs: the last known size of this
 * chat's prompt plus the new text, priced uncached, plus a typical reply.
 * Deliberately on the high side; the real cost replaces it when the reply ends.
 */
export function estimateReservationUsd(a: { lastPromptTokens: number; newChars: number; inputPrice: number; outputPrice: number }): { promptTokens: number; usd: number } {
  const promptTokens = Math.max(0, a.lastPromptTokens) + Math.ceil(Math.max(0, a.newChars) / 4) + 500;
  return { promptTokens, usd: (promptTokens * a.inputPrice + ASSUMED_OUTPUT_TOKENS * a.outputPrice) / 1_000_000 };
}
