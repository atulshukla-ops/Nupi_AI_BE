"use client";
/**
 * Credit usage: one chart. Each team's share of this month's credit as a soft
 * 3D horizontal bar, plus a stacked total bar. No per-user or per-chat detail.
 * Each bar is directly labelled (name + value) so identity never relies on colour.
 */
import { useState } from "react";
import { useMonthlyCredit, useUsage } from "@/hooks/use-selectors";
import { useStore } from "@/lib/store";
import { COMPANY, USER_TYPES, USER_TYPE_ORDER, typeStyle } from "@/shared/user-types";
import type { UserType } from "@/shared/types";
import { cn } from "@/lib/utils";
import { Mascot } from "@/components/mascot/mascot";

export default function UsagePage() {
  const { byType, totalUsd, pct } = useUsage();
  const credit = useMonthlyCredit();
  const [hover, setHover] = useState<UserType | null>(null);
  const monthName = new Date().toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const daysLeft = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate() - new Date().getDate();
  const state = pct >= 100 ? "critical" : pct >= 80 ? "warning" : "ok";
  const settings = useStore((s) => s.typeSettings);
  const rows = USER_TYPE_ORDER.map((t) => ({ t, usd: byType[t], pct: (byType[t] / credit) * 100, budget: settings[t].monthlyBudgetUsd })).sort((a, b) => b.usd - a.usd);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Credit usage</h1>
        <p className="text-sm text-muted-foreground">{monthName} · shared ${credit} API credit · {daysLeft} days left. Team totals only; no per-user or per-chat detail is ever shown.</p>
      </div>

      {/* Headline total */}
      <section className="surface rounded-3xl border p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Used this month</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-4xl font-semibold tabular-nums tracking-tight">${totalUsd.toFixed(2)}</span>
              <span className="text-muted-foreground">of ${credit}</span>
            </div>
          </div>
          <div className={cn("rounded-full px-3 py-1 text-sm font-medium tabular-nums",
            state === "ok" && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
            state === "warning" && "bg-amber-500/15 text-amber-800 dark:text-amber-200",
            state === "critical" && "bg-red-500/15 text-red-700 dark:text-red-300")}>
            {Math.round(pct)}% {state === "ok" ? "· on track" : state === "warning" ? "· banner showing to everyone" : "· hard stop active"}
          </div>
        </div>

        {/* Stacked total bar */}
        <div className="relative mt-5 h-7 w-full overflow-hidden rounded-full bg-muted/70 shadow-[inset_0_2px_4px_rgba(0,0,0,0.08)]" role="img" aria-label={`Total ${Math.round(pct)}% of credit used`}>
          <div className="absolute inset-y-0 left-0 flex gap-[2px]" style={{ width: `${Math.min(100, pct)}%` }}>
            {rows.filter((r) => r.usd > 0).map((r) => (
              <div
                key={r.t}
                style={{ ...typeStyle(r.t), flexGrow: r.usd }}
                onMouseEnter={() => setHover(r.t)}
                onMouseLeave={() => setHover(null)}
                className={cn("h-full min-w-[2px] transition-opacity first:rounded-l-full last:rounded-r-full", hover && hover !== r.t && "opacity-40")}
                title={`${USER_TYPES[r.t].plural}: $${r.usd.toFixed(2)}`}
              >
                <div className="h-full w-full bg-type" style={{ backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.35), rgba(255,255,255,0) 50%, rgba(0,0,0,0.12))" }} />
              </div>
            ))}
          </div>
          {/* 80% marker */}
          <div className="absolute inset-y-0 border-l border-dashed border-foreground/30" style={{ left: "80%" }} aria-hidden />
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>$0</span><span className="ml-auto mr-[14%]">80% banner</span><span>${credit}</span></div>
      </section>

      {/* Per-team bars */}
      <section className="surface rounded-3xl border p-6">
        <h2 className="font-semibold">Spend vs team budget</h2>
        <p className="text-xs text-muted-foreground">Each bar is the team&apos;s spend against the budget set in Type settings.</p>
        <ul className="mt-4 space-y-3">
          {rows.map((r) => {
            const meta = USER_TYPES[r.t];
            const dim = hover && hover !== r.t;
            return (
              <li key={r.t} style={typeStyle(r.t)} className={cn("grid grid-cols-[120px_1fr_auto] items-center gap-3 transition-opacity sm:grid-cols-[160px_1fr_auto]", dim && "opacity-50")}
                onMouseEnter={() => setHover(r.t)} onMouseLeave={() => setHover(null)}>
                <div className="flex min-w-0 items-center gap-2">
                  <Mascot type={r.t} size={26} className="hidden shrink-0 sm:inline-flex [&_.animate-float]:animate-none" />
                  <span className="truncate text-sm font-medium">{meta.plural}</span>
                </div>
                <div className="relative h-6 rounded-full bg-muted/60">
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{
                      width: `${Math.max(1.5, r.budget ? Math.min(100, (r.usd / r.budget) * 100) : 0)}%`,
                      background: "linear-gradient(180deg, color-mix(in oklch, var(--type) 70%, white), var(--type) 55%, color-mix(in oklch, var(--type) 80%, black))",
                      boxShadow: "inset 0 1px 0 rgba(255,255,255,0.5), 0 6px 12px -6px color-mix(in oklch, var(--type) 70%, black)",
                    }}
                    role="img" aria-label={`${meta.plural} ${r.pct.toFixed(1)}% of credit`}
                  />
                </div>
                <div className="w-28 text-right text-sm tabular-nums"><span className="font-medium">${r.usd.toFixed(0)}</span> <span className="text-xs text-muted-foreground">/ ${r.budget}</span><div className="text-[10px] text-muted-foreground">{r.pct.toFixed(1)}% of total</div></div>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">Guardrails: per-user daily cap of {COMPANY.dailyMessageCap} messages · banner at 80% · hard stop at 100% · admin email at 50% and 80%. The server refuses any call that would exceed the credit.</p>
      </section>
    </div>
  );
}
