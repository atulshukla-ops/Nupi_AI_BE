import "server-only";
/**
 * Data access: maps the nupi_ai tables onto the shapes the UI already uses
 * (User, Chat, Message, TypeSettings, Skill, UsageEntry). Ids are bigints
 * and travel as strings.
 */
import { q, one, withTransaction } from "./db";
import type { HistoryRow, StoredBlock } from "./chat/prompt";
import { MONTH_START } from "./billing/period";
import { settle, type Settlement } from "./billing/reserve";
import type { Chat, Message, ModelId, Skill, TeamLook, TypeSettings, UsageEntry, User, UserType } from "@/shared/types";
import { teamMeta } from "@/shared/user-types";
import { HttpError } from "./errors";

export interface UserRow {
  users_master_id: string; email: string; full_name: string | null; avatar_url: string | null; job_title: string | null; phone: string | null;
  access_reason: string | null; type_code: UserType | null; approval_status: User["status"]; is_active: boolean; credits_paused: boolean;
  personal_instructions: string; tour_done: boolean; memory_enabled: boolean; created_on: Date; last_active_on: Date | null; is_deleted: boolean;
  quota_usd: string | null; quota_unlimited: boolean | null; roles: string[] | null;
}

const USER_SQL = `
  SELECT u.users_master_id, u.email, u.full_name, u.avatar_url, u.job_title, u.phone, u.access_reason, t.type_code,
         u.approval_status, u.is_active, u.credits_paused, u.personal_instructions, u.tour_done, u.memory_enabled, u.created_on, u.last_active_on, u.is_deleted,
         (SELECT quota_usd FROM user_token_quota k WHERE k.users_master_id=u.users_master_id AND k.is_deleted=false LIMIT 1) AS quota_usd,
         (SELECT is_unlimited FROM user_token_quota k WHERE k.users_master_id=u.users_master_id AND k.is_deleted=false LIMIT 1) AS quota_unlimited,
         (SELECT array_agg(r.role_name) FROM user_role_mapping m JOIN role_master r ON r.role_master_id=m.role_master_id
            WHERE m.users_master_id=u.users_master_id AND m.is_deleted=false AND r.is_deleted=false) AS roles
  FROM users_master u LEFT JOIN user_type_master t ON t.user_type_master_id=u.user_type_master_id`;

export function toUser(r: UserRow): User {
  const roles = r.roles ?? [];
  return {
    id: r.users_master_id,
    email: r.email,
    fullName: r.full_name ?? r.email.split("@")[0],
    jobTitle: r.job_title ?? "",
    phone: r.phone ?? "",
    reason: r.access_reason ?? "",
    // A person with no team must never fall back to the most privileged one.
    type: r.type_code ?? "qa",
    status: r.approval_status,
    active: r.is_active,
    creditBudgetUsd: Number(r.quota_usd ?? 0),
    creditUnlimited: r.quota_unlimited ?? false,
    creditsPaused: r.credits_paused,
    isAdmin: roles.includes("Admin") && r.type_code === "founder",
    isSubAdmin: roles.includes("SubAdmin"),
    createdAt: r.created_on.toISOString(),
    lastActiveAt: r.last_active_on ? r.last_active_on.toISOString() : null,
    personalInstructions: r.personal_instructions ?? "",
    avatarUrl: r.avatar_url ?? undefined,
    tourDone: r.tour_done,
    memoryEnabled: r.memory_enabled,
  };
}

export const loadUserById = (id: string) => one<UserRow>(`${USER_SQL} WHERE u.users_master_id=$1::bigint`, [id]);
export const loadUserByEmail = (email: string) => one<UserRow>(`${USER_SQL} WHERE lower(u.email)=lower($1) AND u.is_deleted=false`, [email]);
export const listUsers = async () => (await q<UserRow>(`${USER_SQL} WHERE u.is_deleted=false ORDER BY u.created_on`)).map(toUser);

/** The row id of a team that exists now. A code that was never a team, or a deleted one, is refused. */
export const typeId = async (code: UserType) => {
  const r = await one<{ id: string }>(`SELECT user_type_master_id AS id FROM user_type_master WHERE type_code=$1 AND is_deleted=false`, [code]);
  if (!r) throw new HttpError(400, "That team does not exist");
  return r.id;
};
export const modelId = async (code: string) => (await one<{ id: string }>(`SELECT ai_model_master_id AS id FROM ai_model_master WHERE model_code=$1 AND is_deleted=false`, [code]))?.id ?? null;

// ---------- settings ----------
export async function companySettings() {
  const rows = await q<{ setting_key: string; setting_value: string }>(`SELECT setting_key, setting_value FROM company_settings WHERE is_deleted=false`);
  const m = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  return { monthlyCreditUsd: Number(m.monthly_credit_usd ?? 200), dailyMessageCap: Number(m.daily_message_cap ?? 150), allowedDomain: m.allowed_domain ?? "nupipay.com" };
}
export async function setCompanySetting(key: string, value: string, by: string) {
  await q(`UPDATE company_settings SET setting_value=$2, modified_by=$3::bigint, modified_on=now() WHERE setting_key=$1`, [key, value, by]);
}

export async function typeSettings(): Promise<Record<UserType, TypeSettings>> {
  // Keys come out in display order: the seven built-in teams first, then added teams in the order they were made.
  const types = await q<{ type_code: UserType; type_name: string | null; plural_name: string | null; who: string | null; mascot_name: string | null; personality: string | null; tagline: string | null; look: string | null; system_prompt: string; model_code: string | null; monthly_budget_usd: string; is_unlimited: boolean }>(
    `SELECT t.type_code, t.type_name, t.plural_name, t.who, t.mascot_name, t.personality, t.tagline, t.look, t.system_prompt, m.model_code, t.monthly_budget_usd, t.is_unlimited
     FROM user_type_master t LEFT JOIN ai_model_master m ON m.ai_model_master_id=t.default_model_id WHERE t.is_deleted=false ORDER BY t.sort_order, t.user_type_master_id`);
  const skills = await q<{ skill_master_id: string; type_code: UserType; slug: string; skill_name: string; description: string | null; prompt_template: string; icon: string | null; is_enabled: boolean }>(
    `SELECT s.skill_master_id, t.type_code, s.slug, s.skill_name, s.description, s.prompt_template, s.icon, s.is_enabled
     FROM skill_master s JOIN user_type_master t ON t.user_type_master_id=s.user_type_master_id WHERE s.is_deleted=false ORDER BY s.sort_order, s.skill_master_id`);
  const out = {} as Record<UserType, TypeSettings>;
  for (const t of types) {
    const meta = teamMeta(t.type_code, { label: t.type_name ?? undefined, plural: t.plural_name ?? undefined, who: t.who ?? undefined, mascot: t.mascot_name ?? undefined, personality: t.personality ?? undefined, tagline: t.tagline ?? undefined, look: (t.look ?? undefined) as TeamLook | undefined });
    out[t.type_code] = {
      label: meta.label, plural: meta.plural, who: meta.who, mascot: meta.mascot, personality: meta.personality, tagline: meta.tagline, look: meta.look,
      monthlyBudgetUsd: Number(t.monthly_budget_usd),
      budgetUnlimited: t.is_unlimited,
      systemPrompt: t.system_prompt,
      defaultModel: (t.model_code ?? "claude-sonnet-5-5") as ModelId,
      maxReplyLength: "medium",
      fileUploadAllowed: true,
      skills: skills.filter((k) => k.type_code === t.type_code).map(toSkill),
    };
  }
  return out;
}
const toSkill = (k: { skill_master_id: string; slug: string; skill_name: string; description: string | null; prompt_template: string; icon: string | null; is_enabled: boolean }): Skill =>
  ({ id: k.skill_master_id, slug: k.slug, name: k.skill_name, description: k.description ?? "", template: k.prompt_template, icon: k.icon ?? "sparkles", enabled: k.is_enabled });

// ---------- chats ----------
interface ChatRow { chat_master_id: string; users_master_id: string; title: string; model_code: string | null; is_pinned: boolean; is_temporary: boolean; created_on: Date; modified_on: Date | null; last_message_on: Date | null }
const toChat = (c: ChatRow): Chat => ({
  id: c.chat_master_id, userId: c.users_master_id, title: c.title, pinned: c.is_pinned, temporary: c.is_temporary, model: (c.model_code ?? "claude-sonnet-5-5") as ModelId,
  createdAt: c.created_on.toISOString(), updatedAt: (c.last_message_on ?? c.modified_on ?? c.created_on).toISOString(),
});
const CHAT_SQL = `SELECT c.chat_master_id, c.users_master_id, c.title, m.model_code, c.is_pinned, c.is_temporary, c.created_on, c.modified_on, c.last_message_on
  FROM chat_master c LEFT JOIN ai_model_master m ON m.ai_model_master_id=c.ai_model_master_id`;

export const listChats = async (userId: string) => (await q<ChatRow>(`${CHAT_SQL} WHERE c.users_master_id=$1::bigint AND c.is_deleted=false ORDER BY c.is_pinned DESC, COALESCE(c.last_message_on, c.created_on) DESC`, [userId])).map(toChat);
export const loadChat = async (id: string, userId: string) => { const r = await one<ChatRow>(`${CHAT_SQL} WHERE c.chat_master_id=$1::bigint AND c.users_master_id=$2::bigint AND c.is_deleted=false`, [id, userId]); return r ? toChat(r) : null; };
export async function createChat(userId: string, model: string, ip: string | null, device: string | null, temporary = false) {
  const r = await one<{ chat_master_id: string }>(
    `INSERT INTO chat_master (users_master_id, ai_model_master_id, is_temporary, created_by, created_on, creator_ip, creator_device) VALUES ($1::bigint,(SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$2 AND is_deleted=false),$5,$1::bigint,now(),$3,$4) RETURNING chat_master_id`,
    [userId, model, ip, device, temporary]);
  return (await loadChat(r!.chat_master_id, userId))!;
}

interface MsgRow { chat_messages_id: string; chat_master_id: string; role: "user" | "assistant"; content: string; model_code: string | null; skill_master_id: string | null; skill_ids: string[] | null; rating: number | null; is_stopped: boolean; status: string; stop_reason: string | null; created_on: Date; attachments: { id: string; name: string; size: number; mime: string }[] | null }
const toMessage = (m: MsgRow): Message => ({
  id: m.chat_messages_id, chatId: m.chat_master_id, role: m.role, content: m.content, createdAt: m.created_on.toISOString(),
  rating: m.rating === 1 ? "up" : m.rating === -1 ? "down" : null, stopped: m.is_stopped, status: m.status as Message["status"], stopReason: m.stop_reason, model: (m.model_code ?? undefined) as ModelId | undefined,
  skillId: m.skill_master_id ?? undefined, skillIds: m.skill_ids?.length ? m.skill_ids.map(String) : m.skill_master_id ? [m.skill_master_id] : undefined, attachments: m.attachments ?? undefined,
});
const MSG_SQL = `SELECT m.chat_messages_id, m.chat_master_id, m.role, m.content, am.model_code, m.skill_master_id, m.skill_ids, m.rating, m.is_stopped, m.status, m.stop_reason, m.created_on,
  (SELECT json_agg(json_build_object('id', a.chat_attachments_id::text, 'name', a.file_name, 'size', a.size_bytes, 'mime', a.mime_type)) FROM chat_attachments a WHERE a.chat_messages_id=m.chat_messages_id AND a.is_deleted=false) AS attachments
  FROM chat_messages m LEFT JOIN ai_model_master am ON am.ai_model_master_id=m.ai_model_master_id`;

export const listMessages = async (chatId: string) =>
  (await q<MsgRow>(`${MSG_SQL} WHERE m.chat_master_id=$1::bigint AND m.is_deleted=false ORDER BY m.created_on, m.chat_messages_id`, [chatId])).map(toMessage);
export const loadMessage = async (id: string) => { const r = await one<MsgRow>(`${MSG_SQL} WHERE m.chat_messages_id=$1::bigint`, [id]); return r ? toMessage(r) : null; };

export interface NewMessage {
  chatId: string; userId: string; role: "user" | "assistant"; content: string; model?: string | null;
  /** Skills applied to a user message, in the order picked. */
  skillIds?: string[];
  /** The stored blocks of this turn (user rows). */
  contentBlocks?: StoredBlock[] | null;
  status?: "streaming" | "complete";
  /** Idempotency key of the send; set on the assistant row. */
  requestId?: string | null;
}
export async function insertMessage(a: NewMessage) {
  return withTransaction(async () => {
    const r = await one<{ chat_messages_id: string }>(
      `INSERT INTO chat_messages (chat_master_id, role, content, ai_model_master_id, skill_master_id, skill_ids, content_blocks, status, request_id, created_by, created_on)
       VALUES ($1::bigint,$2,$3,(SELECT ai_model_master_id FROM ai_model_master WHERE model_code=$4 AND is_deleted=false),$5::bigint,$10::bigint[],$6::jsonb,$7,$8::uuid,$9::bigint,now()) RETURNING chat_messages_id`,
      [a.chatId, a.role, a.content, a.model ?? null, a.skillIds?.[0] ?? null, a.contentBlocks ? JSON.stringify(a.contentBlocks) : null, a.status ?? "complete", a.requestId ?? null, a.userId, a.skillIds?.length ? a.skillIds : null]);
    const id = r!.chat_messages_id;
    await q(`UPDATE chat_master SET last_message_on=now(), modified_on=now(), modified_by=$2::bigint WHERE chat_master_id=$1::bigint`, [a.chatId, a.userId]);
    return (await loadMessage(id))!;
  });
}

/** Chats whose title or messages contain the text (case-insensitive), newest first. */
export async function searchChats(userId: string, text: string): Promise<string[]> {
  const like = `%${text.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const r = await q<{ id: string }>(`
    SELECT c.chat_master_id AS id FROM chat_master c
    WHERE c.users_master_id=$1::bigint AND c.is_deleted=false
      AND (c.title ILIKE $2 OR EXISTS (SELECT 1 FROM chat_messages m WHERE m.chat_master_id=c.chat_master_id AND m.is_deleted=false AND m.content ILIKE $2))
    ORDER BY COALESCE(c.last_message_on, c.created_on) DESC LIMIT 50`, [userId, like]);
  return r.map((x) => x.id);
}

/** The conversation as the model should see it: stored blocks for user turns, text for replies. */
export async function listHistory(chatId: string): Promise<HistoryRow[]> {
  const rows = await q<{ chat_messages_id: string; role: "user" | "assistant"; content: string; content_blocks: StoredBlock[] | null; status: string; skill_master_id: string | null }>(
    `SELECT chat_messages_id, role, content, content_blocks, status, skill_master_id FROM chat_messages WHERE chat_master_id=$1::bigint AND is_deleted=false ORDER BY created_on, chat_messages_id`, [chatId]);
  return rows.map((r) => ({ id: r.chat_messages_id, role: r.role, content: r.content, contentBlocks: r.content_blocks, status: r.status, skillId: r.skill_master_id }));
}

/** Soft-deletes a message and everything after it in the chat (edit); `inclusive: false` keeps the message itself (regenerate). */
export async function deleteMessagesFrom(chatId: string, fromMessageId: string, by: string, inclusive = true) {
  await q(`UPDATE chat_messages SET is_deleted=true, modified_by=$3::bigint, modified_on=now() WHERE chat_master_id=$1::bigint AND is_deleted=false
           AND (created_on, chat_messages_id) ${inclusive ? ">=" : ">"} ((SELECT created_on FROM chat_messages WHERE chat_messages_id=$2::bigint), $2::bigint)`, [chatId, fromMessageId, by]);
}

/**
 * The prompt a chat runs on. Taken from the team prompt and the person's
 * instructions at the chat's first message and returned unchanged afterwards,
 * so the start of every request in a chat is byte-identical and stays cached.
 */
export async function chatPromptSnapshot(chatId: string, teamPrompt: string, instructions: string, memory: () => Promise<string>) {
  const cur = await one<{ system_prompt_snapshot: string | null; instructions_snapshot: string | null; memory_snapshot: string | null; is_temporary: boolean }>(
    `SELECT system_prompt_snapshot, instructions_snapshot, memory_snapshot, is_temporary FROM chat_master WHERE chat_master_id=$1::bigint`, [chatId]);
  if (cur && cur.system_prompt_snapshot !== null && cur.memory_snapshot !== null)
    return { teamPrompt: cur.system_prompt_snapshot, instructions: cur.instructions_snapshot ?? "", memory: cur.memory_snapshot };
  // First message of the chat (or a chat started before memory existed): take the snapshot now. A temporary chat gets no memories.
  const mem = cur?.is_temporary ? "" : await memory();
  const r = await one<{ system_prompt_snapshot: string; instructions_snapshot: string; memory_snapshot: string }>(
    `UPDATE chat_master SET system_prompt_snapshot=COALESCE(system_prompt_snapshot,$2), instructions_snapshot=COALESCE(instructions_snapshot,$3), memory_snapshot=COALESCE(memory_snapshot,$4)
     WHERE chat_master_id=$1::bigint RETURNING system_prompt_snapshot, instructions_snapshot, memory_snapshot`, [chatId, teamPrompt, instructions, mem]);
  return { teamPrompt: r?.system_prompt_snapshot ?? teamPrompt, instructions: r?.instructions_snapshot ?? instructions, memory: r?.memory_snapshot ?? mem };
}

/** A reply already produced for this idempotency key, if the caller owns it. */
export async function findReplyByRequestId(requestId: string, userId: string) {
  return one<{ chat_messages_id: string; chat_master_id: string; content: string; status: string; stop_reason: string | null }>(
    `SELECT m.chat_messages_id, m.chat_master_id, m.content, m.status, m.stop_reason FROM chat_messages m JOIN chat_master c ON c.chat_master_id=m.chat_master_id
     WHERE m.request_id=$1::uuid AND c.users_master_id=$2::bigint`, [requestId, userId]);
}

/** A skill the person may use: enabled, and on their own team (Founders may use every team's skills). */
export async function loadSkillFor(skillId: string, type: UserType) {
  return one<{ skill_master_id: string; skill_name: string; prompt_template: string }>(
    `SELECT s.skill_master_id, s.skill_name, s.prompt_template FROM skill_master s JOIN user_type_master t ON t.user_type_master_id=s.user_type_master_id
     WHERE s.skill_master_id=$1::bigint AND s.is_deleted=false AND s.is_enabled=true AND ($2='founder' OR t.type_code=$2)`, [skillId, type]);
}

// ---------- usage / credits ----------
interface UsageRow { ai_request_logs_id: string; type_code: UserType; users_master_id: string; model_code: string; request_tokens: number; response_tokens: number; cost_usd: string; created_on: Date }
export const toUsage = (r: UsageRow): UsageEntry =>
  ({ id: r.ai_request_logs_id, type: r.type_code, userId: r.users_master_id, model: r.model_code as ModelId, inputTokens: r.request_tokens, outputTokens: r.response_tokens ?? 0, costUsd: Number(r.cost_usd), createdAt: r.created_on.toISOString() });

const USAGE_SQL = `SELECT l.ai_request_logs_id, t.type_code, l.users_master_id, m.model_code, l.request_tokens, l.response_tokens, l.cost_usd, l.created_on
  FROM ai_request_logs l JOIN ai_model_master m ON m.ai_model_master_id=l.ai_model_master_id LEFT JOIN user_type_master t ON t.user_type_master_id=l.user_type_master_id
  WHERE l.is_deleted=false AND l.status<>'reserved' AND l.log_date >= ${MONTH_START}`;
export const monthUsageAll = async () => (await q<UsageRow>(`${USAGE_SQL} ORDER BY l.created_on`)).map(toUsage);
export const monthUsageFor = async (userId: string) => (await q<UsageRow>(`${USAGE_SQL} AND l.users_master_id=$1::bigint ORDER BY l.created_on`, [userId])).map(toUsage);

export { spendSnapshot } from "./billing/reserve";

export interface ReplyOutcome {
  messageId: string; content: string; status: "complete" | "stopped" | "truncated" | "error"; stopReason: string | null;
  /** Set only when the provider returned a summary of the earlier conversation with this reply. */
  contentBlocks?: StoredBlock[] | null;
}

/**
 * Finishes a reply: saves its text and state and settles its budget
 * reservation (the real charge, or a release when nothing was generated).
 * One transaction, so a reply is never saved without its charge or charged
 * without being saved. The prompt and reply text are not copied into
 * ai_request_logs; chat_messages already holds them.
 */
export async function finishReply(reply: ReplyOutcome, charge: Omit<Settlement, "messageId" | "stopReason"> | null) {
  await withTransaction(async () => {
    await q(`UPDATE chat_messages SET content=$2, is_stopped=$3, status=$4, stop_reason=$5, content_blocks=$6::jsonb, modified_on=now() WHERE chat_messages_id=$1::bigint`,
      [reply.messageId, reply.content, reply.status === "stopped" || reply.status === "error", reply.status, reply.stopReason, reply.contentBlocks?.length ? JSON.stringify(reply.contentBlocks) : null]);
    await settle(reply.messageId, charge ? { ...charge, messageId: reply.messageId, stopReason: reply.stopReason } : null);
  });
}

export async function audit(actor: string, action: string, targetType: string | null, targetId: string | null, details: unknown, ip: string | null, device: string | null) {
  await q(`INSERT INTO admin_audit_log (actor_users_master_id, action, target_type, target_id, details, created_by, created_on, creator_ip, creator_device) VALUES ($1::bigint,$2,$3,$4::bigint,$5,$1::bigint,now(),$6,$7)`,
    [actor, action, targetType, targetId, details == null ? null : JSON.stringify(details), ip, device]);
}
