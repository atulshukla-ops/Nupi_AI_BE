import "server-only";
/**
 * Budget reservations. A reservation is an ai_request_logs row with status
 * 'reserved' and the estimated cost; because spend is summed from that table,
 * money held for a reply in progress counts against the person, the team and
 * the company at once.
 *
 *   checkAndEstimate()  inside the send's transaction: lock, check, estimate
 *   holdReservation()   same transaction: insert the reserved row
 *   settle()            when the reply ends: replace the estimate with the real cost
 *   reapExpired()       close reservations whose request died
 */
import { HttpError } from "../auth";
import { q, one } from "../db";
import type { UserType } from "@/shared/types";
import { estimateReservationUsd, refuse, type BudgetState } from "./budget";
import type { Prices, TokenUsage } from "./pricing";
import { promptTokens } from "./pricing";
import { DAY_START, MONTH_START, TODAY } from "./period";

/** SQL: chat_messages.created_on (a zone-less timestamp written with now()) as an instant. */
const MSG_INSTANT = `(m.created_on AT TIME ZONE current_setting('TimeZone'))`;

const RESERVATION_MINUTES = 10;

export interface Spend { userUsd: number; teamUsd: number; companyUsd: number; todayMessages: number }

/** This month's spend (open reservations included) and today's message count. */
export async function spendSnapshot(userId: string, type: UserType): Promise<Spend> {
  const r = await one<{ user_usd: string; team_usd: string; company_usd: string; today_msgs: string }>(`
    SELECT
      COALESCE((SELECT sum(cost_usd) FROM ai_request_logs WHERE users_master_id=$1::bigint AND kind='chat' AND is_deleted=false AND log_date >= ${MONTH_START}),0) AS user_usd,
      COALESCE((SELECT sum(l.cost_usd) FROM ai_request_logs l JOIN user_type_master t ON t.user_type_master_id=l.user_type_master_id WHERE t.type_code=$2 AND l.is_deleted=false AND l.log_date >= ${MONTH_START}),0) AS team_usd,
      COALESCE((SELECT sum(cost_usd) FROM ai_request_logs WHERE is_deleted=false AND log_date >= ${MONTH_START}),0) AS company_usd,
      (SELECT count(*) FROM chat_messages m JOIN chat_master c ON c.chat_master_id=m.chat_master_id WHERE c.users_master_id=$1::bigint AND m.role='user' AND m.is_deleted=false AND ${MSG_INSTANT} >= ${DAY_START}) AS today_msgs`,
    [userId, type]);
  return { userUsd: Number(r!.user_usd), teamUsd: Number(r!.team_usd), companyUsd: Number(r!.company_usd), todayMessages: Number(r!.today_msgs) };
}

/**
 * Must run inside the send's transaction. Locks the person's quota row, so two
 * sends from the same person are checked one after the other and the second
 * sees the first one's reservation. Throws the refusal, or returns the estimate to hold.
 */
export async function checkAndEstimate(a: {
  userId: string; type: UserType; chatId: string; creditsPaused: boolean; addsMessage: boolean; newChars: number;
  company: { monthlyCreditUsd: number; dailyMessageCap: number }; prices: Prices;
}): Promise<{ promptTokens: number; usd: number }> {
  const quota = await one<{ quota_usd: string; is_unlimited: boolean }>(`SELECT quota_usd, is_unlimited FROM user_token_quota WHERE users_master_id=$1::bigint AND is_deleted=false FOR UPDATE`, [a.userId]);
  await reapExpired(a.userId);
  const [team, spent, flight, last] = await Promise.all([
    one<{ monthly_budget_usd: string; is_unlimited: boolean }>(`SELECT monthly_budget_usd, is_unlimited FROM user_type_master WHERE type_code=$1`, [a.type]),
    spendSnapshot(a.userId, a.type),
    one<{ n: string }>(`SELECT count(*) AS n FROM ai_request_logs WHERE users_master_id=$1::bigint AND status='reserved' AND is_deleted=false`, [a.userId]),
    one<{ request_tokens: number }>(`SELECT l.request_tokens FROM ai_request_logs l JOIN chat_messages m ON m.chat_messages_id=l.chat_messages_id
       WHERE m.chat_master_id=$1::bigint AND l.status<>'reserved' AND l.request_tokens > 0 AND l.is_deleted=false ORDER BY l.ai_request_logs_id DESC LIMIT 1`, [a.chatId]),
  ]);
  const state: BudgetState = {
    creditsPaused: a.creditsPaused,
    // A person with no quota row, or a team that does not exist, has nothing to spend.
    user: { amountUsd: Number(quota?.quota_usd ?? 0), unlimited: quota?.is_unlimited ?? false },
    team: { amountUsd: Number(team?.monthly_budget_usd ?? 0), unlimited: team?.is_unlimited ?? false },
    companyUsd: a.company.monthlyCreditUsd,
    spent,
    dailyMessageCap: a.company.dailyMessageCap,
    todayMessages: spent.todayMessages,
    addsMessage: a.addsMessage,
    inFlight: Number(flight?.n ?? 0),
  };
  const no = refuse(state);
  if (no) throw new HttpError(no.status, no.message, no.code);
  return estimateReservationUsd({ lastPromptTokens: last?.request_tokens ?? 0, newChars: a.newChars, inputPrice: a.prices.input, outputPrice: a.prices.output });
}

/** Same transaction as checkAndEstimate: the money is held from this moment. */
export async function holdReservation(a: { userId: string; type: UserType; model: string; messageId: string; requestId: string; estimate: { promptTokens: number; usd: number } }) {
  await q(`
    INSERT INTO ai_request_logs (users_master_id, ai_model_master_id, user_type_master_id, chat_messages_id, request_id, kind, request_payload, request_tokens, cost_usd, status, request_time, log_date, expires_on, created_by, created_on)
    VALUES ($1::bigint,(SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$2 AND is_deleted=false),(SELECT user_type_master_id FROM user_type_master WHERE type_code=$3),$4::bigint,$5::uuid,'chat','',$6,$7,'reserved',now(),${TODAY},now() + interval '${RESERVATION_MINUTES} minutes',$1::bigint,now())`,
    [a.userId, a.model, a.type, a.messageId, a.requestId, a.estimate.promptTokens, a.estimate.usd]);
}

export interface Settlement {
  userId: string; messageId: string; model: string;
  /** The model that actually answered, when a fallback took over. */
  servedModel?: string | null;
  usage: TokenUsage; costUsd: number;
  /** ok | stopped | error | estimated */
  status: string; stopReason: string | null;
}

/**
 * Replaces a reservation with what really happened. `null` releases it: nothing
 * was generated, so nothing is charged. Call inside the transaction that saves
 * the reply. Each reservation is settled at most once (it must still be 'reserved').
 */
export async function settle(messageId: string, s: Settlement | null) {
  if (!s) {
    await q(`UPDATE ai_request_logs SET status='error', cost_usd=0, request_tokens=0, response_tokens=0, response_time=now(), expires_on=NULL, modified_on=now() WHERE chat_messages_id=$1::bigint AND status='reserved'`, [messageId]);
    return;
  }
  const prompt = promptTokens(s.usage), tokens = prompt + s.usage.output;
  const row = await one<{ ai_request_logs_id: string }>(`
    UPDATE ai_request_logs SET request_tokens=$2, response_tokens=$3, cache_read_tokens=$4, cache_write_5m_tokens=$5, cache_write_1h_tokens=$6, cost_usd=$7, status=$8, stop_reason=$9,
           served_model_id=(SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$10 AND is_deleted=false), response_time=now(), expires_on=NULL, modified_on=now()
    WHERE chat_messages_id=$1::bigint AND status='reserved' RETURNING ai_request_logs_id`,
    [messageId, prompt, s.usage.output, s.usage.cacheRead, s.usage.cacheWrite5m, s.usage.cacheWrite1h, s.costUsd, s.status, s.stopReason, s.servedModel ?? s.model]);
  // No open reservation: it was already settled or reaped. Charging again would bill the reply twice.
  if (!row) return;
  // Quota + ledger (house-style bookkeeping; the authoritative spend is ai_request_logs).
  const prev = await one<{ consumed_tokens: string }>(`UPDATE user_token_quota SET consumed_tokens=consumed_tokens+$2, consumed_usd=consumed_usd+$3, modified_on=now(), modified_by=$1::bigint WHERE users_master_id=$1::bigint AND is_deleted=false RETURNING consumed_tokens`, [s.userId, tokens, s.costUsd]);
  const closing = Number(prev?.consumed_tokens ?? tokens);
  await q(`INSERT INTO token_ledger (users_master_id, transaction_type, opening_balance, debit, credit, closing_balance, remarks, amount_usd, ai_request_logs_id, created_by, created_on)
           VALUES ($1::bigint,'Debit',$2,$3,0,$4,$5,$6,$7::bigint,$1::bigint,now())`, [s.userId, closing - tokens, tokens, closing, `${s.servedModel ?? s.model} reply`, s.costUsd, row.ai_request_logs_id]);
  await q(`UPDATE chat_messages SET request_tokens=$2, response_tokens=$3, cost_usd=$4 WHERE chat_messages_id=$1::bigint`, [messageId, prompt, s.usage.output, s.costUsd]);
}

/**
 * Closes reservations whose request never finished (the server stopped mid-reply).
 * The model was sent the prompt and wrote whatever text was saved before the
 * stop, so both are charged at list price and marked 'estimated'; the reply
 * keeps its saved text and is marked interrupted. Returns how many were closed.
 */
export async function reapExpired(userId?: string): Promise<number> {
  const rows = await q<{ chat_messages_id: string | null }>(`
    UPDATE ai_request_logs l SET status='estimated', response_time=now(), expires_on=NULL, modified_on=now(),
           response_tokens = x.out_tokens,
           cost_usd = (l.request_tokens * x.in_price + x.out_tokens * x.out_price) / 1000000
    FROM (SELECT r.ai_request_logs_id AS id, COALESCE(p.input_price_per_1m,0) AS in_price, COALESCE(p.output_price_per_1m,0) AS out_price,
                 ceil(length(COALESCE(cm.content,'')) / 4.0)::int AS out_tokens
          FROM ai_request_logs r LEFT JOIN ai_model_master p ON p.ai_model_master_id=r.ai_model_master_id LEFT JOIN chat_messages cm ON cm.chat_messages_id=r.chat_messages_id
          WHERE r.status='reserved') x
    WHERE l.ai_request_logs_id = x.id AND l.status='reserved' AND l.expires_on < now() ${userId ? "AND l.users_master_id=$1::bigint" : ""} RETURNING l.chat_messages_id`, userId ? [userId] : []);
  const ids = rows.map((r) => r.chat_messages_id).filter((x): x is string => !!x);
  if (ids.length) await q(`UPDATE chat_messages SET status='interrupted', is_stopped=true, modified_on=now() WHERE chat_messages_id = ANY($1::bigint[]) AND status='streaming'`, [ids]);
  return rows.length;
}
