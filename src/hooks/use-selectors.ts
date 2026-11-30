"use client";
/**
 * Stable hooks over the mock store.
 * Selectors that build new arrays/objects must be shallow-compared or memoised,
 * otherwise React's useSyncExternalStore re-renders forever.
 */
import { useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useStore, selectUserChats, selectChatMessages, selectPendingUsers } from "@/lib/store";
import type { UserType } from "@/shared/types";
import { COMPANY, USER_TYPE_ORDER } from "@/shared/user-types";

export function useUserChats(userId: string) {
  return useStore(useShallow((s) => selectUserChats(s, userId)));
}

export function useChatMessages(chatId: string | null) {
  return useStore(useShallow((s) => (chatId ? selectChatMessages(s, chatId) : [])));
}

export function usePendingUsers() {
  return useStore(useShallow(selectPendingUsers));
}

export function usePendingCount() {
  return useStore((s) => s.users.reduce((n, u) => n + (u.status === "pending" ? 1 : 0), 0));
}

/** Month spend per team (USD), total and percentage of the monthly credit. */
export function useMonthlyCredit() {
  return useStore((s) => s.monthlyCreditUsd ?? COMPANY.monthlyCreditUsd);
}

export function useUsage() {
  const usage = useStore((s) => s.usage);
  const override = useStore((s) => s.spendOverrideUsd);
  const credit = useMonthlyCredit();
  return useMemo(() => {
    const by: Record<UserType, number> = { founder: 0, legal: 0, marketing: 0, sales: 0, hr: 0, qa: 0, finance: 0 };
    for (const u of usage) by[u.type] += u.costUsd;
    const real = Object.values(by).reduce((a, b) => a + b, 0);
    const total = override ?? real;
    // When overriding for a demo, scale teams proportionally so the chart stays coherent.
    const scale = real > 0 ? total / real : 0;
    const byType = Object.fromEntries(USER_TYPE_ORDER.map((t) => [t, by[t] * scale])) as Record<UserType, number>;
    return { byType, totalUsd: total, pct: credit ? (total / credit) * 100 : 0 };
  }, [usage, override, credit]);
}

export function useDailyCount(userId: string) {
  return useStore((s) => {
    const c = s.dailyCounts[userId];
    return c && c.date === new Date().toISOString().slice(0, 10) ? c.count : 0;
  });
}

/** Month-to-date spend for one user (USD). */
export function useUserSpend(userId: string) {
  return useStore((s) => s.usage.reduce((a, u) => a + (u.userId === userId ? u.costUsd : 0), 0));
}

/** Credit allocation picture for a team: budget, assigned to approved users, remaining, spent. */
export function useTeamAllocation(type: UserType) {
  const budget = useStore((s) => s.typeSettings[type].monthlyBudgetUsd);
  const assigned = useStore((s) => s.users.reduce((a, u) => a + (u.type === type && u.status === "approved" ? u.creditBudgetUsd : 0), 0));
  const spent = useStore((s) => s.usage.reduce((a, u) => a + (u.type === type ? u.costUsd : 0), 0));
  return { budget, assigned, remaining: Math.max(0, budget - assigned), spent };
}

/** Sum of all team budgets vs the company credit. */
export function useBudgetTotals() {
  const settings = useStore((s) => s.typeSettings);
  const credit = useMonthlyCredit();
  const allocated = USER_TYPE_ORDER.reduce((a, t) => a + settings[t].monthlyBudgetUsd, 0);
  return { allocated, credit, unallocated: credit - allocated };
}

/** Skills a user may run. Founders get every team's skills (their own first, then others grouped). */
export function useSkillsFor(type: UserType) {
  const settings = useStore((s) => s.typeSettings);
  return useMemo(() => {
    const own = settings[type].skills.filter((k) => k.enabled);
    if (type !== "founder") return own;
    const seen = new Set(own.map((k) => k.slug));
    const rest = USER_TYPE_ORDER.filter((t) => t !== "founder").flatMap((t) => settings[t].skills.filter((k) => k.enabled && !seen.has(k.slug) && (seen.add(k.slug), true)));
    return [...own, ...rest];
  }, [settings, type]);
}
