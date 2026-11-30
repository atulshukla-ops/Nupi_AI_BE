"use client";
/**
 * Credit allocation. The company's monthly credit is editable at the top;
 * below it, one card per team with a slider, a segmented assigned/spent meter
 * and member avatars. Budgets cannot drop below what is already assigned.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Pencil, Users } from "lucide-react";
import { toast } from "sonner";
import { motion } from "motion/react";
import { useStore } from "@/lib/store";
import { useMonthlyCredit } from "@/hooks/use-selectors";
import { USER_TYPES, USER_TYPE_ORDER, typeStyle } from "@/shared/user-types";
import type { UserType } from "@/shared/types";
import { Icon3D } from "@/components/shared/icon3d";
import { UserAvatar } from "@/components/shared/user-avatar";
import { cn } from "@/lib/utils";

const TEAM_ICON: Record<UserType, string> = { founder: "crown", legal: "scales", marketing: "megaphone", sales: "handshake", hr: "heart", qa: "magnifier", finance: "calculator" };

export default function CreditsPage() {
  const settings = useStore((s) => s.typeSettings);
  const users = useStore((s) => s.users);
  const usage = useStore((s) => s.usage);
  const update = useStore((s) => s.updateTypeSettings);
  const setMonthlyCredit = useStore((s) => s.setMonthlyCredit);
  const credit = useMonthlyCredit();
  const [editingCredit, setEditingCredit] = useState(false);
  const [creditDraft, setCreditDraft] = useState(String(credit));

  const rows = useMemo(() => USER_TYPE_ORDER.map((t) => {
    const members = users.filter((u) => u.type === t && u.status === "approved");
    const assigned = members.reduce((a, u) => a + u.creditBudgetUsd, 0);
    const spent = usage.filter((u) => u.type === t).reduce((a, u) => a + u.costUsd, 0);
    return { t, budget: settings[t].monthlyBudgetUsd, members, assigned, spent };
  }), [settings, users, usage]);
  const allocated = rows.reduce((a, r) => a + r.budget, 0);
  const free = credit - allocated;
  const spentTotal = rows.reduce((a, r) => a + r.spent, 0);

  function setBudget(t: UserType, v: number) {
    const row = rows.find((r) => r.t === t)!;
    const max = credit - (allocated - row.budget);
    const next = Math.max(row.assigned, Math.min(max, Math.round(v)));
    if (Math.round(v) < row.assigned) toast.error(`$${row.assigned} is already assigned to ${USER_TYPES[t].plural}`);
    update(t, { monthlyBudgetUsd: next });
  }
  function commitCredit() {
    const n = Math.round(Number(creditDraft));
    if (!Number.isFinite(n) || n < allocated) { toast.error(`Credit cannot be below the $${allocated} already allocated to teams`); setCreditDraft(String(credit)); setEditingCredit(false); return; }
    setMonthlyCredit(n); setEditingCredit(false); toast.success(`Monthly credit set to $${n}`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">Credit allocation</h1>
        <p className="text-sm text-muted-foreground">Set the company credit, split it across teams, then hand it out per person at approval.</p>
      </div>

      {/* Company credit */}
      <section className="surface-raised relative overflow-hidden rounded-3xl p-6">
        <div className="mesh pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative grid gap-6 lg:grid-cols-[auto_1fr] lg:items-center">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Monthly company credit</div>
            {editingCredit ? (
              <form onSubmit={(e) => { e.preventDefault(); commitCredit(); }} className="mt-2 flex items-center gap-2">
                <div className="field flex items-center gap-1 px-3"><span className="text-muted-foreground">$</span><input autoFocus type="number" min={allocated} step={10} value={creditDraft} onChange={(e) => setCreditDraft(e.target.value)} onBlur={commitCredit} className="h-12 w-32 bg-transparent font-display text-3xl font-extrabold outline-none" aria-label="Monthly company credit" /></div>
                <button type="submit" className="btn-brand grid size-10 place-items-center rounded-full" aria-label="Save"><Check className="size-4" /></button>
              </form>
            ) : (
              <button onClick={() => { setCreditDraft(String(credit)); setEditingCredit(true); }} className="group mt-1 inline-flex items-baseline gap-2 rounded-xl px-1 text-left hover:bg-muted/50" title="Edit monthly credit">
                <span className="font-display text-4xl font-extrabold tabular-nums">${credit}</span>
                <span className="text-sm text-muted-foreground">/ month</span>
                <Pencil className="size-4 text-muted-foreground opacity-0 transition group-hover:opacity-100" />
              </button>
            )}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
              <span>Allocated <strong className="text-foreground">${allocated}</strong></span>
              <span>Spent <strong className="text-foreground">${spentTotal.toFixed(0)}</strong></span>
              <span className={cn(free > 0 ? "text-emerald-600 dark:text-emerald-300" : "")}>Unallocated <strong>${free}</strong></span>
            </div>
          </div>
          <div>
            <Meter segments={rows.filter((r) => r.budget > 0).map((r) => ({ key: r.t, value: r.budget, spent: r.spent }))} total={credit} height={22} />
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
              {rows.map((r) => <span key={r.t} style={typeStyle(r.t)} className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-type" />{USER_TYPES[r.t].plural} <span className="text-muted-foreground">${r.budget}</span></span>)}
            </div>
          </div>
        </div>
      </section>

      {/* Team cards */}
      <section className="grid gap-4 md:grid-cols-2">
        {rows.map((r, i) => {
          const meta = USER_TYPES[r.t];
          const max = credit - (allocated - r.budget);
          const assignedPct = r.budget ? Math.min(100, (r.assigned / r.budget) * 100) : 0;
          const spentPct = r.budget ? Math.min(100, (r.spent / r.budget) * 100) : 0;
          return (
            <motion.div key={r.t} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} style={typeStyle(r.t)} className="surface relative overflow-hidden rounded-3xl p-5">
              <div className="absolute -right-8 -top-8 size-28 rounded-full bg-type/10 blur-2xl" />
              {/* Header row */}
              <div className="relative flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-type-soft"><Icon3D name={TEAM_ICON[r.t]} size={26} /></span>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-lg font-bold leading-tight">{meta.plural}</div>
                  <div className="truncate text-xs text-muted-foreground">{r.members.length} member{r.members.length === 1 ? "" : "s"} · ${r.assigned} assigned · ${r.spent.toFixed(0)} spent</div>
                </div>
                <div className="field flex h-11 items-center gap-1 px-3"><span className="text-sm text-muted-foreground">$</span><input type="number" min={r.assigned} max={max} value={r.budget} onChange={(e) => setBudget(r.t, Number(e.target.value) || 0)} className="w-14 bg-transparent text-right font-display text-xl font-bold outline-none" aria-label={`${meta.plural} monthly budget`} /></div>
              </div>
              {/* Slider */}
              <div className="relative mt-5">
                <input type="range" min={0} max={credit} step={1} value={r.budget} onChange={(e) => setBudget(r.t, Number(e.target.value))} className="range-type w-full" style={{ ["--p" as string]: `${credit ? (r.budget / credit) * 100 : 0}%` }} aria-label={`${meta.plural} budget slider`} />
                <div className="mt-2 flex justify-between text-[11px] text-muted-foreground"><span>$0</span><span>Up to ${max} available</span></div>
              </div>
              {/* Segmented meter */}
              <div className="relative mt-5 rounded-2xl bg-type-tint p-3.5 ring-1 ring-type/10">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-type" /> Spent <strong className="text-foreground">{spentPct.toFixed(0)}%</strong></span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-type/40" /> Assigned <strong className="text-foreground">{assignedPct.toFixed(0)}%</strong></span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-sm bg-card ring-1 ring-border" /> Free <strong className="text-foreground">${Math.max(0, r.budget - r.assigned)}</strong></span>
                </div>
                <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-card/80 ring-1 ring-border/60">
                  <div className="absolute inset-y-0 left-0 rounded-full bg-type/35 transition-[width] duration-500" style={{ width: `${assignedPct}%` }} />
                  <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-type/80 to-type transition-[width] duration-700" style={{ width: `${spentPct}%` }} />
                  {spentPct > 0 && spentPct < 100 && <span className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow ring-2 ring-type" style={{ left: `${spentPct}%` }} />}
                </div>
              </div>
              {/* Footer */}
              <div className="relative mt-4 flex items-center justify-between">
                {r.members.length > 0 ? (
                  <div className="flex -space-x-2">
                    {r.members.slice(0, 6).map((m) => <UserAvatar key={m.id} user={m} size={28} className="ring-2 ring-card" />)}
                    {r.members.length > 6 && <span className="grid size-7 place-items-center rounded-full bg-muted text-[10px] font-semibold ring-2 ring-card">+{r.members.length - 6}</span>}
                  </div>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Users className="size-3.5" /> No approved members yet</span>
                )}
                <Link href="/admin/users" className="btn-soft inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-type">Manage members <ArrowRight className="size-3" /></Link>
              </div>
            </motion.div>
          );
        })}
      </section>
    </div>
  );
}

/** Stacked company meter: one segment per team with its spend shown as a darker fill inside the segment. */
function Meter({ segments, total, height }: { segments: { key: UserType; value: number; spent: number }[]; total: number; height: number }) {
  return (
    <div className="flex w-full gap-[3px] overflow-hidden rounded-full bg-muted/70 p-[3px]" style={{ height }} role="img" aria-label="Credit split by team">
      {segments.map((s) => (
        <div key={s.key} style={{ ...typeStyle(s.key), width: `${total ? (s.value / total) * 100 : 0}%` }} className="relative h-full overflow-hidden rounded-full bg-type/35 transition-[width] duration-500" title={`${USER_TYPES[s.key].plural}: $${s.value} budget · $${s.spent.toFixed(0)} spent`}>
          <div className="h-full rounded-full bg-type" style={{ width: `${s.value ? Math.min(100, (s.spent / s.value) * 100) : 0}%` }} />
        </div>
      ))}
    </div>
  );
}
