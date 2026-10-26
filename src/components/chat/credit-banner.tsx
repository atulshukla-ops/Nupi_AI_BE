"use client";
/** Shown to everyone when the shared monthly credit passes 80%. */
import { AlertTriangle } from "lucide-react";
import { useMonthlyCredit, useUsage } from "@/hooks/use-selectors";

export function CreditBanner() {
  const { pct } = useUsage();
  const credit = useMonthlyCredit();
  if (pct < 80 || pct >= 100) return null;
  return (
    <div role="status" className="flex items-center gap-2 border-b border-amber-500/20 bg-gradient-to-r from-amber-100/80 via-amber-50 to-amber-100/80 px-4 py-2 text-xs text-amber-900 dark:from-amber-900/30 dark:via-amber-950/30 dark:to-amber-900/30 dark:text-amber-200">
      <AlertTriangle className="size-3.5 shrink-0" />
      <span>
        The team has used <strong>{Math.round(pct)}%</strong> of this month&apos;s ${credit} API credit. Replies pause automatically at 100% and resume next month.
      </span>
    </div>
  );
}
