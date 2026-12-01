/**
 * Shared domain types for NUPI AI.
 *
 * These are the shapes the API sends and the browser holds. The backend maps
 * them from the nupi_ai tables (src/server/repo.ts in the backend repository).
 * This file exists in both repositories; change both together.
 */

/** A team's id. Seven are built in; admins can add more, so this is any team code the server knows. */
export type UserType = string;

/** The built-in mascot artwork and colour a team uses. An added team borrows one of these. */
export type TeamLook =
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
  /** Off = nothing is remembered between chats and no chat is read for memories. */
  memoryEnabled?: boolean;
}

export interface Attachment {
  id: string;
  name: string;
  size: number;
  mime: string;
  /** Local preview URL for an image picked in this browser session. Not sent by the server. */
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
  /** Set when the message was produced by a prebuilt skill button. With several skills, the first one. */
  skillId?: string;
  /** Every skill applied to the message, in the order they were picked (up to three). */
  skillIds?: string[];
  /** True while the assistant reply is still streaming. */
  streaming?: boolean;
  /** True if the user pressed Stop before the reply finished. */
  stopped?: boolean;
  /** Server state of a reply. "truncated" means it hit the length limit. */
  status?: "streaming" | "complete" | "stopped" | "truncated" | "error" | "interrupted";
  stopReason?: string | null;
  model?: ModelId;
}

/** One lasting fact the assistant remembers about a person. */
export interface MemoryItem {
  id: string;
  category: "role" | "project" | "preference" | "people" | "task" | "tool";
  content: string;
  pinned: boolean;
  /** extracted = picked up from a chat; user = typed or reworded by the person. */
  source: "extracted" | "user";
  sourceChatId: string | null;
  lastConfirmedOn: string;
  createdAt: string;
}

export interface Chat {
  id: string;
  /** A temporary chat neither uses nor creates memories. */
  temporary?: boolean;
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
  /** Name and look of the team, editable by admins. */
  label: string;
  plural: string;
  who: string;
  /** The teammate's name. */
  mascot: string;
  personality: string;
  tagline: string;
  look: TeamLook;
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
