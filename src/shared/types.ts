/**
 * Shared domain types for NUPI AI.
 *
 * In the UI prototype these shapes are held in a client-side mock store.
 * When Supabase is wired in, they map 1:1 onto database tables
 * (profiles, chats, messages, type_settings, skills, usage_log).
 */

export type UserType =
  | "founder"
  | "legal"
  | "marketing"
  | "sales"
  | "hr"
  | "qa"
  | "finance";

export type ModelId =
  | "claude-fable-5-1"
  | "claude-opus-5-5"
  | "claude-sonnet-5-5"
  | "claude-haiku-5-5";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface User {
  id: string;
  email: string;
  fullName: string;
  jobTitle: string;
  phone: string;
  reason: string;
  type: UserType;
  status: ApprovalStatus;
  /** Admin on/off switch. Off = cannot log in, session ends. */
  active: boolean;
  /** Monthly credit assigned by the admin at approval (USD). */
  creditBudgetUsd: number;
  /** No personal limit. Explicit: a credit of 0 means no spending. */
  creditUnlimited?: boolean;
  /** Admin can pause spending without removing access. */
  creditsPaused: boolean;
  /** Founder admin: full control, can assign roles. */
  isAdmin: boolean;
  /** Acts on behalf of an admin: approvals, credits, access, prompts, skills. Cannot change roles. */
  isSubAdmin: boolean;
  createdAt: string;
  lastActiveAt: string | null;
  /** Optional personal instructions, like personal preferences. */
  personalInstructions: string;
  avatarUrl?: string;
  /** Set after the user finishes (or skips) the guided tour. */
  tourDone?: boolean;
}

export interface Attachment {
  id: string;
  name: string;
  size: number;
  mime: string;
  /** Object URL in the prototype; signed Storage URL later. */
  url?: string;
}

export interface Message {
  id: string;
  chatId: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  rating?: "up" | "down" | null;
  attachments?: Attachment[];
  /** Set when the message was produced by a prebuilt skill button. */
  skillId?: string;
  /** True while the assistant reply is still streaming. */
  streaming?: boolean;
  /** True if the user pressed Stop before the reply finished. */
  stopped?: boolean;
  /** Server state of a reply. "truncated" means it hit the length limit. */
  status?: "streaming" | "complete" | "stopped" | "truncated" | "error" | "interrupted";
  stopReason?: string | null;
  model?: ModelId;
}

export interface Chat {
  id: string;
  userId: string;
  title: string;
  pinned: boolean;
  model: ModelId;
  createdAt: string;
  updatedAt: string;
}

export interface Skill {
  id: string;
  name: string;
  /** Slash command, e.g. "review-contract" → typed as /review-contract. */
  slug: string;
  /** Lucide icon name (see skill-icons.tsx). */
  icon: string;
  description: string;
  /** Prompt template. Placeholders: {pasted text}, {file}, {company policy}. */
  template: string;
  enabled: boolean;
}

export interface TypeSettings {
  /** Share of the company monthly credit reserved for this team (USD). */
  monthlyBudgetUsd: number;
  /** No team limit. Explicit: a budget of 0 means no spending. */
  budgetUnlimited?: boolean;
  systemPrompt: string;
  defaultModel: ModelId;
  maxReplyLength: "short" | "medium" | "long";
  fileUploadAllowed: boolean;
  skills: Skill[];
}

/** One row per API call; aggregated per team for the admin chart. */
export interface UsageEntry {
  id: string;
  type: UserType;
  /** Who spent it. Admins see amounts per person, never content. */
  userId: string;
  model: ModelId;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  createdAt: string;
}
