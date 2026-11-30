"use client";
/**
 * Client store: a cache of what the server holds in Postgres, shaped exactly
 * as the components expect. Every action updates the cache immediately and
 * calls the API; on failure it reports the error and reloads from the server.
 * Nothing is persisted in the browser any more.
 */
import { create } from "zustand";
import { toast } from "sonner";
import type { Chat, Message, ModelId, Skill, TypeSettings, UsageEntry, User, UserType } from "@/shared/types";
import { COMPANY, MODELS, USER_TYPE_ORDER } from "@/shared/user-types";
import { estimateTokens, mockTitle } from "./mock/responses";
import { api, ApiError } from "./api";

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const now = () => new Date().toISOString();
const todayKey = () => new Date().toISOString().slice(0, 10);

export interface PendingSignup { type: UserType; email: string; suggestedName: string; avatarUrl?: string }
export type SignInOutcome = "existing" | "new" | "wrong-domain" | "switched-off" | "rejected" | "pending";

interface Bootstrap {
  user: User | null;
  company?: { monthlyCreditUsd: number; dailyMessageCap: number; allowedDomain: string };
  typeSettings?: Record<UserType, TypeSettings>;
  chats?: Chat[]; messages?: Message[]; usage?: UsageEntry[]; users?: User[]; todayMessages?: number;
}

interface State {
  hydrated: boolean;
  users: User[];
  chats: Chat[];
  messages: Message[];
  typeSettings: Record<UserType, TypeSettings>;
  usage: UsageEntry[];
  dailyCounts: Record<string, { date: string; count: number }>;
  sessionUserId: string | null;
  pendingSignup: PendingSignup | null;
  spendOverrideUsd: number | null;
  monthlyCreditUsd: number;
  dailyMessageCap: number;
  forcedLogoutNotice: boolean;

  // ----- session -----
  loadSession: () => Promise<User | null>;
  signInGoogle: (credential: string, type: UserType) => Promise<{ outcome: SignInOutcome }>;
  signInDev: (email: string, name: string, type: UserType) => Promise<{ outcome: SignInOutcome }>;
  submitDetails: (d: { fullName: string; jobTitle: string; phone: string; reason: string }) => Promise<void>;
  signOut: () => void;
  signOutEverywhere: () => void;
  switchSession: (email: string | null) => Promise<void>;
  clearForcedLogoutNotice: () => void;
  startSignup: (type: UserType) => void;

  // ----- admin -----
  approveUser: (id: string, creditBudgetUsd: number) => void;
  rejectUser: (id: string) => void;
  setUserActive: (id: string, active: boolean) => Promise<void>;
  setUserCredits: (id: string, creditBudgetUsd: number) => Promise<void>;
  setCreditsPaused: (id: string, paused: boolean) => Promise<void>;
  setUserRole: (id: string, role: "member" | "subadmin" | "admin") => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  updateTypeSettings: (type: UserType, patch: Partial<Omit<TypeSettings, "skills">>) => void;
  addSkill: (type: UserType, skill: Omit<Skill, "id">) => void;
  updateSkill: (type: UserType, skillId: string, patch: Partial<Skill>) => void;
  removeSkill: (type: UserType, skillId: string) => void;
  setMonthlyCredit: (usd: number) => void;

  // ----- chats -----
  createChat: (userId: string, model: ModelId) => Promise<Chat>;
  renameChat: (id: string, title: string) => void;
  togglePin: (id: string) => void;
  deleteChat: (id: string) => void;
  setChatModel: (id: string, model: ModelId) => void;
  /** Local-only placeholder (assistant bubble while streaming). */
  addMessage: (m: Omit<Message, "id" | "createdAt">) => Message;
  /** Stores the user's turn on the server. */
  postUserMessage: (m: { chatId: string; content: string; skillId?: string; attachments?: Message["attachments"] }) => Promise<Message>;
  replaceMessageId: (tempId: string, id: string) => void;
  updateMessage: (id: string, patch: Partial<Message>) => void;
  /** `localOnly`: just drop them from the screen; the server removes them as part of the next send (edit / regenerate). */
  deleteMessagesFrom: (chatId: string, messageId: string, localOnly?: boolean) => void;
  rateMessage: (id: string, rating: "up" | "down" | null) => void;
  touchChat: (id: string) => void;
  autoTitle: (chatId: string, firstMessage: string) => void;

  // ----- usage / caps -----
  recordUsage: (type: UserType, model: ModelId, input: string, output: string, userId: string) => void;
  recordUsageTokens: (type: UserType, model: ModelId, inputTokens: number, outputTokens: number, userId: string, costUsd?: number) => void;
  incrementDaily: (userId: string) => number;
  dailyCount: (userId: string) => number;
  monthSpendUsd: () => number;
  setSpendOverride: (usd: number | null) => void;

  // ----- user prefs -----
  updateUser: (id: string, patch: Partial<User>) => void;
}

const emptyTypes = () => Object.fromEntries(USER_TYPE_ORDER.map((t) => [t, { monthlyBudgetUsd: 0, systemPrompt: "", defaultModel: "claude-sonnet-5-5", maxReplyLength: "medium", fileUploadAllowed: true, skills: [] } satisfies TypeSettings])) as unknown as Record<UserType, TypeSettings>;

function fail(e: unknown, fallback = "Something went wrong") {
  toast.error(e instanceof Error ? e.message : fallback);
  void useStore.getState().loadSession();
}

export const useStore = create<State>()((set, get) => ({
  hydrated: false,
  users: [],
  chats: [],
  messages: [],
  typeSettings: emptyTypes(),
  usage: [],
  dailyCounts: {},
  sessionUserId: null,
  pendingSignup: null,
  spendOverrideUsd: null,
  monthlyCreditUsd: COMPANY.monthlyCreditUsd,
  dailyMessageCap: COMPANY.dailyMessageCap,
  forcedLogoutNotice: false,

  loadSession: async () => {
    try {
      const b = await api<Bootstrap>("/api/bootstrap");
      const me = b.user;
      const users = b.users?.length ? b.users : me ? [me] : [];
      set({
        hydrated: true,
        sessionUserId: me?.id ?? null,
        users: me && !users.some((u) => u.id === me.id) ? [me, ...users] : users,
        chats: b.chats ?? [],
        messages: b.messages ?? [],
        usage: b.usage ?? [],
        typeSettings: b.typeSettings ?? get().typeSettings,
        monthlyCreditUsd: b.company?.monthlyCreditUsd ?? get().monthlyCreditUsd,
        dailyMessageCap: b.company?.dailyMessageCap ?? get().dailyMessageCap,
        dailyCounts: me ? { [me.id]: { date: todayKey(), count: b.todayMessages ?? 0 } } : {},
      });
      return me;
    } catch (e) {
      set({ hydrated: true, sessionUserId: null });
      if (!(e instanceof ApiError && e.status === 401)) toast.error(e instanceof Error ? e.message : "Could not reach the server");
      return null;
    }
  },
  signInGoogle: async (credential, type) => {
    const r = await api<{ outcome: SignInOutcome }>("/api/auth/google", { method: "POST", json: { accessToken: credential, type } });
    await get().loadSession();
    return r;
  },
  signInDev: async (email, name, type) => {
    const r = await api<{ outcome: SignInOutcome }>("/api/auth/dev", { method: "POST", json: { email, name, type } });
    const me = await get().loadSession();
    if (r.outcome === "new" && me) set({ pendingSignup: { type: me.type, email: me.email, suggestedName: me.fullName, avatarUrl: me.avatarUrl } });
    return r;
  },
  submitDetails: async (d) => {
    const { user } = await api<{ user: User }>("/api/auth/details", { method: "POST", json: d });
    set((s) => ({ pendingSignup: null, users: s.users.map((u) => (u.id === user.id ? user : u)) }));
  },
  startSignup: (type) => set((s) => ({ pendingSignup: s.pendingSignup ? { ...s.pendingSignup, type } : null })),
  signOut: () => { set({ sessionUserId: null, chats: [], messages: [], pendingSignup: null }); void api("/api/auth/logout", { method: "POST" }).catch(() => {}); },
  signOutEverywhere: () => { set({ sessionUserId: null, chats: [], messages: [], pendingSignup: null }); void api("/api/auth/logout-all", { method: "POST" }).catch(() => {}); },
  switchSession: async (email) => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    if (email) await api("/api/auth/dev", { method: "POST", json: { email } }).catch(fail);
    await get().loadSession();
  },
  clearForcedLogoutNotice: () => set({ forcedLogoutNotice: false }),

  // ----- admin (optimistic + API) -----
  approveUser: (id, creditBudgetUsd) => {
    set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, status: "approved", creditBudgetUsd } : u)) }));
    api<{ users: User[] }>(`/api/admin/users/${id}`, { method: "PATCH", json: { action: "approve", value: creditBudgetUsd } }).then((r) => set({ users: r.users })).catch(fail);
  },
  rejectUser: (id) => {
    set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, status: "rejected" } : u)) }));
    api<{ users: User[] }>(`/api/admin/users/${id}`, { method: "PATCH", json: { action: "reject" } }).then((r) => set({ users: r.users })).catch(fail);
  },
  setUserActive: (id, active) => {
    set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, active } : u)) }));
    return api<{ users: User[] }>(`/api/admin/users/${id}`, { method: "PATCH", json: { action: "active", value: active } }).then((r) => set({ users: r.users })).catch(fail);
  },
  setUserCredits: (id, creditBudgetUsd) => {
    set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, creditBudgetUsd } : u)) }));
    return api<{ users: User[] }>(`/api/admin/users/${id}`, { method: "PATCH", json: { action: "credit", value: creditBudgetUsd } }).then((r) => set({ users: r.users })).catch(fail);
  },
  setCreditsPaused: (id, paused) => {
    set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, creditsPaused: paused } : u)) }));
    return api<{ users: User[] }>(`/api/admin/users/${id}`, { method: "PATCH", json: { action: "pause", value: paused } }).then((r) => set({ users: r.users })).catch(fail);
  },
  setUserRole: (id, role) => {
    set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, isAdmin: role === "admin", isSubAdmin: role === "subadmin" } : u)) }));
    return api<{ users: User[] }>(`/api/admin/users/${id}`, { method: "PATCH", json: { action: "role", value: role } }).then((r) => set({ users: r.users })).catch(fail);
  },
  deleteUser: (id) => {
    set((s) => ({ users: s.users.filter((u) => u.id !== id) }));
    return api<{ users: User[] }>(`/api/admin/users/${id}`, { method: "DELETE" }).then((r) => set({ users: r.users })).catch(fail);
  },
  updateTypeSettings: (type, patch) => {
    set((s) => ({ typeSettings: { ...s.typeSettings, [type]: { ...s.typeSettings[type], ...patch } } }));
    api<{ typeSettings: Record<UserType, TypeSettings> }>(`/api/admin/types/${type}`, { method: "PATCH", json: patch }).then((r) => set({ typeSettings: r.typeSettings })).catch(fail);
  },
  addSkill: (type, skill) => {
    set((s) => ({ typeSettings: { ...s.typeSettings, [type]: { ...s.typeSettings[type], skills: [...s.typeSettings[type].skills, { ...skill, id: "tmp-" + uid() }] } } }));
    api<{ typeSettings: Record<UserType, TypeSettings> }>(`/api/admin/skills`, { method: "POST", json: { type, ...skill } }).then((r) => set({ typeSettings: r.typeSettings })).catch(fail);
  },
  updateSkill: (type, skillId, patch) => {
    set((s) => ({ typeSettings: { ...s.typeSettings, [type]: { ...s.typeSettings[type], skills: s.typeSettings[type].skills.map((k) => (k.id === skillId ? { ...k, ...patch } : k)) } } }));
    api<{ typeSettings: Record<UserType, TypeSettings> }>(`/api/admin/skills/${skillId}`, { method: "PATCH", json: patch }).then((r) => set({ typeSettings: r.typeSettings })).catch(fail);
  },
  removeSkill: (type, skillId) => {
    set((s) => ({ typeSettings: { ...s.typeSettings, [type]: { ...s.typeSettings[type], skills: s.typeSettings[type].skills.filter((k) => k.id !== skillId) } } }));
    api<{ typeSettings: Record<UserType, TypeSettings> }>(`/api/admin/skills/${skillId}`, { method: "DELETE" }).then((r) => set({ typeSettings: r.typeSettings })).catch(fail);
  },
  setMonthlyCredit: (usd) => {
    set({ monthlyCreditUsd: Math.max(0, Math.round(usd)) });
    api<{ company: { monthlyCreditUsd: number } }>(`/api/admin/settings`, { method: "PATCH", json: { monthlyCreditUsd: usd } }).then((r) => set({ monthlyCreditUsd: r.company.monthlyCreditUsd })).catch(fail);
  },

  // ----- chats -----
  createChat: async (_userId, model) => {
    const { chat } = await api<{ chat: Chat }>("/api/chats", { method: "POST", json: { model } });
    set((s) => ({ chats: [chat, ...s.chats] }));
    return chat;
  },
  renameChat: (id, title) => {
    set((s) => ({ chats: s.chats.map((c) => (c.id === id ? { ...c, title } : c)) }));
    api(`/api/chats/${id}`, { method: "PATCH", json: { title } }).catch(fail);
  },
  togglePin: (id) => {
    const pinned = !get().chats.find((c) => c.id === id)?.pinned;
    set((s) => ({ chats: s.chats.map((c) => (c.id === id ? { ...c, pinned } : c)) }));
    api(`/api/chats/${id}`, { method: "PATCH", json: { pinned } }).catch(fail);
  },
  deleteChat: (id) => {
    set((s) => ({ chats: s.chats.filter((c) => c.id !== id), messages: s.messages.filter((m) => m.chatId !== id) }));
    api(`/api/chats/${id}`, { method: "DELETE" }).catch(fail);
  },
  setChatModel: (id, model) => {
    set((s) => ({ chats: s.chats.map((c) => (c.id === id ? { ...c, model } : c)) }));
    api(`/api/chats/${id}`, { method: "PATCH", json: { model } }).catch(fail);
  },
  addMessage: (m) => {
    const msg: Message = { ...m, id: "tmp-" + uid(), createdAt: now() };
    set((s) => ({ messages: [...s.messages, msg] }));
    return msg;
  },
  postUserMessage: async (m) => {
    const { message } = await api<{ message: Message }>(`/api/chats/${m.chatId}/messages`, { method: "POST", json: { content: m.content, skillId: m.skillId, attachments: m.attachments?.map((a) => ({ name: a.name, size: a.size, mime: a.mime })) } });
    // Keep local attachment ids (they key the in-browser file bytes) while the server owns the message id.
    const merged: Message = { ...message, attachments: m.attachments?.length ? m.attachments : message.attachments };
    set((s) => ({ messages: [...s.messages, merged] }));
    return merged;
  },
  replaceMessageId: (tempId, id) => set((s) => ({ messages: s.messages.map((m) => (m.id === tempId ? { ...m, id } : m)) })),
  updateMessage: (id, patch) => set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
  deleteMessagesFrom: (chatId, messageId, localOnly) => {
    const list = get().messages.filter((m) => m.chatId === chatId);
    const idx = list.findIndex((m) => m.id === messageId);
    if (idx < 0) return;
    const drop = new Set(list.slice(idx).map((m) => m.id));
    set((s) => ({ messages: s.messages.filter((m) => !drop.has(m.id)) }));
    if (!localOnly && !messageId.startsWith("tmp-")) api(`/api/chats/${chatId}/messages?from=${messageId}`, { method: "DELETE" }).catch(fail);
  },
  rateMessage: (id, rating) => {
    set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, rating } : m)) }));
    if (!id.startsWith("tmp-")) api(`/api/messages/${id}`, { method: "PATCH", json: { rating } }).catch(fail);
  },
  touchChat: (id) => set((s) => ({ chats: s.chats.map((c) => (c.id === id ? { ...c, updatedAt: now() } : c)) })),
  autoTitle: (chatId, first) => {
    const c = get().chats.find((x) => x.id === chatId);
    if (!c || c.title !== "New chat") return;
    const title = mockTitle(first);
    set((s) => ({ chats: s.chats.map((x) => (x.id === chatId ? { ...x, title } : x)) }));
    api(`/api/chats/${chatId}`, { method: "PATCH", json: { title } }).catch(() => {});
  },

  // ----- usage (server is authoritative; these keep the meters live between reloads) -----
  recordUsage: (type, model, input, output, userId) => {
    const inputTokens = estimateTokens(input), outputTokens = estimateTokens(output);
    const p = MODELS[model];
    const costUsd = (inputTokens * p.inPer1M + outputTokens * p.outPer1M) / 1_000_000;
    set((s) => ({ usage: [...s.usage, { id: uid(), type, userId, model, inputTokens, outputTokens, costUsd, createdAt: now() }] }));
  },
  recordUsageTokens: (type, model, inputTokens, outputTokens, userId, costUsd) => {
    const p = MODELS[model];
    const cost = costUsd ?? (inputTokens * p.inPer1M + outputTokens * p.outPer1M) / 1_000_000;
    set((s) => ({ usage: [...s.usage, { id: uid(), type, userId, model, inputTokens, outputTokens, costUsd: cost, createdAt: now() }] }));
  },
  incrementDaily: (userId) => {
    const key = todayKey();
    const cur = get().dailyCounts[userId];
    const count = cur && cur.date === key ? cur.count + 1 : 1;
    set((s) => ({ dailyCounts: { ...s.dailyCounts, [userId]: { date: key, count } } }));
    return count;
  },
  dailyCount: (userId) => { const cur = get().dailyCounts[userId]; return cur && cur.date === todayKey() ? cur.count : 0; },
  monthSpendUsd: () => { const o = get().spendOverrideUsd; return o !== null ? o : get().usage.reduce((a, u) => a + u.costUsd, 0); },
  setSpendOverride: (usd) => set({ spendOverrideUsd: usd }),

  updateUser: (id, patch) => {
    set((s) => ({ users: s.users.map((u) => (u.id === id ? { ...u, ...patch } : u)) }));
    if (id === get().sessionUserId) api("/api/me", { method: "PATCH", json: { personalInstructions: patch.personalInstructions, tourDone: patch.tourDone } }).catch(fail);
  },
}));

/* ---------- Derived selectors (plain functions, not hooks) ---------- */
export function selectCurrentUser(s: State): User | null { return s.users.find((u) => u.id === s.sessionUserId) ?? null; }
export function selectUserChats(s: State, userId: string): Chat[] {
  return s.chats.filter((c) => c.userId === userId).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
}
export function selectChatMessages(s: State, chatId: string): Message[] { return s.messages.filter((m) => m.chatId === chatId); }
export function selectPendingUsers(s: State): User[] { return s.users.filter((u) => u.status === "pending").sort((a, b) => b.createdAt.localeCompare(a.createdAt)); }
