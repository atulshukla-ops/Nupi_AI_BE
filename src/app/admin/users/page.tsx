"use client";
/**
 * Users by type. Team picker as a strip of budget cards; members as people
 * cards with a spend ring, an explicit role control, a credit block and three
 * always-clickable actions (access, credits, delete). Every action opens a
 * dialog that either confirms or explains why it is not possible, so nothing
 * on the card is ever silently disabled.
 * Other people's mascots are never shown; each person is an initials avatar
 * tinted by their team colour.
 */
import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { Crown, PauseCircle, Pencil, PlayCircle, Power, Search, Shield, ShieldCheck, Trash2, UserCheck, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { useTeamAllocation, useUserSpend } from "@/hooks/use-selectors";
import type { User, UserType } from "@/shared/types";
import { USER_TYPES, USER_TYPE_ORDER, typeStyle } from "@/shared/user-types";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/hooks/use-current-user";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Icon3D } from "@/components/shared/icon3d";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

const TEAM_ICON: Record<UserType, string> = { founder: "crown", legal: "scales", marketing: "megaphone", sales: "handshake", hr: "heart", qa: "magnifier", finance: "calculator" };

type Role = "member" | "subadmin" | "admin";
const ROLE: Record<Role, { short: string; icon: typeof Shield; blurb: string }> = {
  member: { short: "Member", icon: UserRound, blurb: "Uses NUPI AI within their monthly credit. No admin console." },
  subadmin: { short: "Sub-admin", icon: Shield, blurb: "Acts for the admins: approves people, sets credits, switches access, pauses spending, edits prompts and skills, and can name other sub-admins. Cannot grant or remove Admin." },
  admin: { short: "Admin", icon: ShieldCheck, blurb: "Founders only. Full control, including who is an admin or sub-admin. Admins cannot be switched off or deleted." },
};
const roleOf = (u: User): Role => (u.isAdmin ? "admin" : u.isSubAdmin ? "subadmin" : "member");
const roleWords = (r: Role) => (r === "admin" ? "an admin" : r === "subadmin" ? "a sub-admin" : "a member");

export default function UsersPage() {
  const users = useStore((s) => s.users);
  const [tab, setTab] = useState<UserType>("founder");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const approved = useMemo(() => users.filter((u) => u.status === "approved"), [users]);
  const matches = useMemo(() => (q ? approved.filter((u) => `${u.fullName} ${u.email} ${u.jobTitle}`.toLowerCase().includes(q)) : []), [approved, q]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Users by type</h1>
          <p className="text-sm text-muted-foreground">Pick a team to see its people, their role, credit and access. Every change asks you to confirm first.</p>
        </div>
        <label className="field flex h-11 w-full items-center gap-2 rounded-full px-4 sm:w-72">
          <Search className="size-4 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find anyone by name or email" className="w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" aria-label="Search people" />
          {query && <button type="button" onClick={() => setQuery("")} className="rounded-full p-0.5 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="size-3.5" /></button>}
        </label>
      </div>

      {q ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{matches.length ? `${matches.length} ${matches.length === 1 ? "person" : "people"} matching “${query}” across all teams` : `Nobody matches “${query}”. Pending sign-ups are under Approvals.`}</p>
          <div className="grid gap-3 md:grid-cols-2">
            {matches.map((u, i) => <div key={u.id} style={typeStyle(u.type)}><PersonCard user={u} index={i} /></div>)}
          </div>
        </div>
      ) : (
        <>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {USER_TYPE_ORDER.map((t) => <TeamTab key={t} type={t} active={tab === t} count={approved.filter((u) => u.type === t).length} onClick={() => setTab(t)} />)}
          </div>
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} style={typeStyle(tab)}>
            <TeamMembers type={tab} users={approved.filter((u) => u.type === tab)} />
          </motion.div>
        </>
      )}
    </div>
  );
}

function TeamTab({ type, active, count, onClick }: { type: UserType; active: boolean; count: number; onClick: () => void }) {
  const a = useTeamAllocation(type);
  const pct = a.budget ? Math.min(100, (a.spent / a.budget) * 100) : 0;
  return (
    <button onClick={onClick} style={typeStyle(type)} className={cn("relative flex min-w-[150px] shrink-0 items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition", active ? "border-type/40 bg-type-tint shadow-[0_0_0_3px_color-mix(in_oklch,var(--type)_14%,transparent)]" : "surface hover:border-type/30")} aria-pressed={active}>
      <Ring pct={pct} size={38}><Icon3D name={TEAM_ICON[type]} size={18} /></Ring>
      <span className="min-w-0"><span className="block text-sm font-semibold">{USER_TYPES[type].plural}</span><span className="block text-[11px] text-muted-foreground">{count} {count === 1 ? "person" : "people"} · ${a.spent.toFixed(0)} / ${a.budget}</span></span>
    </button>
  );
}

function Ring({ pct, size, children, stroke = 3 }: { pct: number; size: number; children?: React.ReactNode; stroke?: number }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90"><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border)" strokeWidth={stroke} /><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={pct >= 100 ? "var(--destructive)" : pct >= 80 ? "oklch(0.75 0.15 75)" : "var(--type)"} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, pct) / 100)} className="transition-[stroke-dashoffset] duration-700" /></svg>
      <span className="relative">{children}</span>
    </span>
  );
}

function TeamMembers({ type, users }: { type: UserType; users: User[] }) {
  const alloc = useTeamAllocation(type);
  const meta = USER_TYPES[type];
  const sorted = useMemo(() => [...users].sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || Number(b.isSubAdmin) - Number(a.isSubAdmin) || a.fullName.localeCompare(b.fullName)), [users]);
  return (
    <div className="space-y-4">
      <div className="surface-raised flex flex-wrap items-center gap-x-8 gap-y-3 rounded-3xl px-5 py-4">
        <Stat label="Team budget" value={`$${alloc.budget}`} />
        <Stat label="Assigned" value={`$${alloc.assigned.toFixed(0)}`} />
        <Stat label="Left to assign" value={`$${alloc.remaining.toFixed(0)}`} accent />
        <Stat label="Spent so far" value={`$${alloc.spent.toFixed(2)}`} />
        <div className="ml-auto min-w-[200px] flex-1">
          <div className="mb-1 flex justify-between text-[11px] text-muted-foreground"><span>Assigned {alloc.budget ? Math.round((alloc.assigned / alloc.budget) * 100) : 0}%</span><span>Spent {alloc.budget ? Math.round((alloc.spent / alloc.budget) * 100) : 0}%</span></div>
          <div className="relative h-2.5 overflow-hidden rounded-full bg-muted"><div className="absolute inset-y-0 left-0 rounded-full bg-type/35" style={{ width: `${alloc.budget ? Math.min(100, (alloc.assigned / alloc.budget) * 100) : 0}%` }} /><div className="absolute inset-y-0 left-0 rounded-full bg-type" style={{ width: `${alloc.budget ? Math.min(100, (alloc.spent / alloc.budget) * 100) : 0}%` }} /></div>
        </div>
      </div>
      {alloc.budget === 0 && users.length > 0 && (
        <p className="rounded-2xl bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-200">This team has no budget yet, so nobody here can be given credit. Set it under <span className="font-semibold">Credit allocation</span> first.</p>
      )}

      {users.length === 0 ? (
        <div className="surface flex flex-col items-center gap-3 rounded-3xl p-10 text-center"><Icon3D name={TEAM_ICON[type]} size={56} /><p className="text-sm text-muted-foreground">No approved {meta.plural} yet. Approvals land here once accepted.</p></div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {sorted.map((u, i) => <PersonCard key={u.id} user={u} index={i} />)}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return <div><div className="text-[11px] text-muted-foreground">{label}</div><div className={cn("font-display text-lg font-bold tabular-nums", accent && "text-type")}>{value}</div></div>;
}

/* ------------------------------------------------------------------------ */
/* Person card + its dialogs                                                 */
/* ------------------------------------------------------------------------ */

type Pending = { kind: "access" } | { kind: "delete" } | { kind: "role"; role: Role } | { kind: "credit" };

function PersonCard({ user: u, index }: { user: User; index: number }) {
  const me = useCurrentUser()!;
  const spent = useUserSpend(u.id);
  const chatCount = useStore((s) => s.chats.filter((c) => c.userId === u.id).length);
  const alloc = useTeamAllocation(u.type);
  const setActive = useStore((s) => s.setUserActive);
  const setPaused = useStore((s) => s.setCreditsPaused);
  const setCredits = useStore((s) => s.setUserCredits);
  const setUserRole = useStore((s) => s.setUserRole);
  const deleteUser = useStore((s) => s.deleteUser);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);

  const isMe = u.id === me.id;
  const role = roleOf(u);
  const state = !u.active ? "off" : u.creditsPaused ? "paused" : "active";
  const pct = u.creditBudgetUsd > 0 ? Math.min(100, (spent / u.creditBudgetUsd) * 100) : 0;

  // Who may change this person's role, and to what.
  const roleOptions: Role[] = u.type === "founder" && me.isAdmin ? ["member", "subadmin", "admin"] : ["member", "subadmin"];
  const roleLocked = isMe ? "You cannot change your own role." : u.isAdmin && !me.isAdmin ? "Only an admin can change another admin's role." : null;

  // Blockers are surfaced inside the dialogs instead of disabling buttons.
  const accessBlock = isMe ? "You cannot switch yourself off. Ask another admin if you need to." : u.isAdmin && u.active ? "Admins cannot be switched off. Make them a Member first, then switch them off." : null;
  const deleteBlock = isMe ? "You cannot delete your own account." : u.isAdmin ? "Admins cannot be deleted. Make them a Member first, then delete." : null;
  const canDemote = u.isAdmin && me.isAdmin && !isMe;

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    try { await fn(); toast.success(ok); } finally { setBusy(false); setPending(null); }
  }
  function togglePause() {
    const next = !u.creditsPaused;
    void setPaused(u.id, next);
    toast.success(next ? `${u.fullName}: credits paused` : `${u.fullName}: credits resumed`, { action: { label: "Undo", onClick: () => void setPaused(u.id, !next) } });
  }

  return (
    <>
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }} className={cn("surface relative overflow-hidden rounded-3xl p-4", state === "off" && "opacity-80")}>
        <div className="absolute -right-10 -top-10 size-32 rounded-full bg-type/10 blur-2xl" />

        {/* Identity */}
        <div className="relative flex items-start gap-3">
          <Ring pct={pct} size={60} stroke={4}><UserAvatar user={u} size={46} /></Ring>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate font-display text-[15px] font-bold">{u.fullName}</span>
              <RoleChip role={role} />
              {isMe && <span className="rounded-md bg-type-soft px-1.5 py-0.5 text-[10px] font-semibold text-type">You</span>}
            </div>
            <div className="truncate text-xs text-muted-foreground">{u.email}</div>
            <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{[u.jobTitle || USER_TYPES[u.type].label, `${chatCount} chat${chatCount === 1 ? "" : "s"}`, `last active ${u.lastActiveAt ? relative(u.lastActiveAt) : "never"}`].join(" · ")}</div>
          </div>
          <StatusPill state={state} />
        </div>

        {/* Role */}
        <div className="relative mt-4 rounded-2xl bg-muted/40 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Role</div>
            {roleLocked ? (
              <span className="text-[11px] text-muted-foreground">{roleLocked}</span>
            ) : (
              <div className="inline-flex rounded-xl bg-card p-0.5 text-[11px] font-semibold shadow-sm ring-1 ring-border" role="radiogroup" aria-label="Role">
                {roleOptions.map((r) => {
                  const I = ROLE[r].icon;
                  return (
                    <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => role !== r && setPending({ kind: "role", role: r })}
                      className={cn("inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1.5 transition", role === r ? "bg-type text-white shadow-sm" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                      <I className="size-3" /> {ROLE[r].short}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">{ROLE[role].blurb}</p>
        </div>

        {/* Credit */}
        <button type="button" onClick={() => setPending({ kind: "credit" })} className="group relative mt-3 w-full rounded-2xl bg-type-tint p-3 text-left ring-1 ring-type/10 transition hover:ring-type/30">
          <div className="flex items-baseline justify-between gap-2">
            <div><span className="font-display text-lg font-bold tabular-nums">${spent.toFixed(2)}</span><span className="ml-1.5 text-xs text-muted-foreground">of ${u.creditBudgetUsd} this month</span></div>
            <span className="inline-flex items-center gap-1 rounded-full bg-card/80 px-2 py-1 text-[11px] font-semibold text-type shadow-sm"><Pencil className="size-3" /> Edit credit</span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-card/80"><div className={cn("h-full rounded-full transition-[width] duration-700", pct >= 100 ? "bg-destructive" : pct >= 80 ? "bg-amber-500" : "bg-type")} style={{ width: `${pct}%` }} /></div>
          {u.creditBudgetUsd === 0 && <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-300">No credit yet, so they cannot send messages.</p>}
        </button>

        {/* Actions — always clickable; the dialog explains when something is not possible */}
        <div className="relative mt-3 grid grid-cols-[1fr_1fr_auto] gap-2">
          <button type="button" onClick={() => setPending({ kind: "access" })} className={cn("inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold", u.active ? "btn-soft" : "btn-type")}>
            {u.active ? <><Power className="size-3.5 text-destructive" /> Switch off</> : <><UserCheck className="size-3.5" /> Switch on</>}
          </button>
          <button type="button" onClick={togglePause} disabled={!u.active} title={!u.active ? "Switch access on first" : undefined} className={cn("inline-flex h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold disabled:opacity-50", u.creditsPaused ? "btn-type" : "btn-soft")}>
            {u.creditsPaused ? <><PlayCircle className="size-3.5" /> Resume credits</> : <><PauseCircle className="size-3.5 text-amber-600" /> Pause credits</>}
          </button>
          <button type="button" onClick={() => setPending({ kind: "delete" })} className="btn-danger grid size-10 place-items-center rounded-xl" aria-label="Delete user" title="Delete user"><Trash2 className="size-4" /></button>
        </div>
      </motion.div>

      {/* Access */}
      <ConfirmDialog
        open={pending?.kind === "access"} onClose={() => setPending(null)} busy={busy}
        tone={u.active ? "danger" : "type"} icon={u.active ? Power : UserCheck}
        title={accessBlock ? `${u.fullName} cannot be switched off` : u.active ? `Switch off ${u.fullName}?` : `Switch on ${u.fullName}?`}
        description={accessBlock ?? (u.active ? "They are signed out on every device right now and cannot log in until switched back on. Their chats and credit are kept." : "They can sign in with Google again right away, with their previous credit.")}
        confirmLabel={accessBlock ? (canDemote ? "Make them a Member" : null) : u.active ? "Switch off" : "Switch on"}
        onConfirm={() => accessBlock ? run(() => setUserRole(u.id, "member"), `${u.fullName} is now a member. You can switch them off now.`) : run(() => setActive(u.id, !u.active), `${u.fullName} switched ${u.active ? "off" : "on"}`)}
      />

      {/* Delete */}
      <ConfirmDialog
        open={pending?.kind === "delete"} onClose={() => setPending(null)} busy={busy}
        tone="danger" icon={Trash2}
        title={deleteBlock ? `${u.fullName} cannot be deleted` : `Delete ${u.fullName} permanently?`}
        description={deleteBlock ?? `${u.active ? "They are signed out everywhere immediately. " : ""}This removes the account and all ${chatCount} of their chats, messages and uploaded files. It cannot be undone. If you only want to stop them for a while, switch access off instead.`}
        confirmLabel={deleteBlock ? (canDemote ? "Make them a Member" : null) : "Delete forever"} cancelLabel={deleteBlock ? "Got it" : "Keep"}
        onConfirm={() => deleteBlock ? run(() => setUserRole(u.id, "member"), `${u.fullName} is now a member. You can delete them now.`) : run(() => deleteUser(u.id), `${u.fullName} deleted`)}
      />

      {/* Role */}
      {pending?.kind === "role" && (
        <ConfirmDialog
          open onClose={() => setPending(null)} busy={busy}
          tone={pending.role === "member" ? "neutral" : "type"} icon={ROLE[pending.role].icon}
          title={`Make ${u.fullName} ${roleWords(pending.role)}?`}
          description={`${ROLE[pending.role].blurb}${pending.role === "member" ? " They lose the admin console the next time it loads." : " It applies the next time their app loads, usually within seconds."}`}
          confirmLabel={`Make ${ROLE[pending.role].short}`}
          onConfirm={() => run(() => setUserRole(u.id, pending.role), `${u.fullName} is now ${roleWords(pending.role)}`)}
        />
      )}

      {/* Credit */}
      {pending?.kind === "credit" && (
        <EditCreditDialog user={u} maxExtra={alloc.remaining} teamBudget={alloc.budget} onClose={() => setPending(null)} onSave={(v) => run(() => setCredits(u.id, v), `${u.fullName}: $${v}/month`)} />
      )}
    </>
  );
}

function RoleChip({ role }: { role: Role }) {
  if (role === "member") return null;
  const I = role === "admin" ? Crown : Shield;
  return <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold", role === "admin" ? "bg-amber-500/15 text-amber-800 dark:text-amber-200" : "bg-type-soft text-type")}><I className="size-2.5" /> {ROLE[role].short}</span>;
}

function StatusPill({ state }: { state: "active" | "paused" | "off" }) {
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold", state === "active" && "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300", state === "paused" && "bg-amber-500/15 text-amber-800 dark:text-amber-200", state === "off" && "bg-muted text-muted-foreground")}>{state === "active" ? "Active" : state === "paused" ? "Credits paused" : "Access off"}</span>;
}

function ConfirmDialog({ open, onClose, busy, tone, icon: I, title, description, confirmLabel, cancelLabel, onConfirm }: {
  open: boolean; onClose: () => void; busy: boolean; tone: "danger" | "type" | "neutral"; icon: typeof Power;
  title: string; description: string; confirmLabel: string | null; cancelLabel?: string; onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <AlertDialogContent className="max-w-md">
        <div className="flex items-start gap-4">
          <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", tone === "danger" ? "bg-destructive/10 text-destructive" : tone === "type" ? "bg-type-soft text-type" : "bg-muted text-foreground")}><I className="size-5" /></span>
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle className="font-display text-xl">{title}</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">{description}</AlertDialogDescription>
          </AlertDialogHeader>
        </div>
        <AlertDialogFooter className="mt-2">
          <AlertDialogCancel className="btn-soft rounded-full border-0" disabled={busy}>{cancelLabel ?? (confirmLabel ? "Cancel" : "Got it")}</AlertDialogCancel>
          {confirmLabel && (
            <AlertDialogAction className={cn("rounded-full px-5", tone === "danger" ? "btn-danger" : "btn-type")} disabled={busy} onClick={(e) => { e.preventDefault(); onConfirm(); }}>{busy ? "Working…" : confirmLabel}</AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function EditCreditDialog({ user, maxExtra, teamBudget, onClose, onSave }: { user: User; maxExtra: number; teamBudget: number; onClose: () => void; onSave: (v: number) => void }) {
  const max = user.creditBudgetUsd + maxExtra;
  const [val, setVal] = useState(String(user.creditBudgetUsd));
  const n = Number(val);
  const invalid = !Number.isFinite(n) || n < 0 || n > max;
  const presets = [5, 10, 20, 50].filter((p) => p <= max);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" style={typeStyle(user.type)}>
        <div className="flex items-center gap-3"><UserAvatar user={user} size={44} /><DialogHeader className="text-left"><DialogTitle className="font-display text-xl">Monthly credit · {user.fullName}</DialogTitle><DialogDescription>{teamBudget === 0 ? `The ${USER_TYPES[user.type].plural} team has no budget yet. Set one under Credit allocation first.` : `Up to $${max.toFixed(0)}: their current $${user.creditBudgetUsd} plus $${maxExtra.toFixed(0)} unassigned in the team budget.`}</DialogDescription></DialogHeader></div>
        <div className="field mt-2 flex items-center gap-2 px-4"><span className="text-muted-foreground">$</span><input type="number" min={0} max={max} value={val} onChange={(e) => setVal(e.target.value)} className="h-12 w-full bg-transparent font-display text-2xl font-bold outline-none" autoFocus /><span className="text-xs text-muted-foreground">/ month</span></div>
        <input type="range" min={0} max={max} step={1} value={Math.min(max, Math.max(0, n || 0))} onChange={(e) => setVal(e.target.value)} className="range-type mt-2 w-full" style={{ ["--p" as string]: `${max ? (Math.min(max, Math.max(0, n || 0)) / max) * 100 : 0}%` }} aria-label="Credit slider" disabled={max === 0} />
        {presets.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {presets.map((p) => <button key={p} type="button" onClick={() => setVal(String(p))} className={cn("rounded-full px-3 py-1 text-xs font-semibold transition", n === p ? "btn-type" : "btn-soft")}>${p}</button>)}
            <button type="button" onClick={() => setVal(String(max))} className={cn("rounded-full px-3 py-1 text-xs font-semibold transition", n === max ? "btn-type" : "btn-soft")}>Max ${max.toFixed(0)}</button>
          </div>
        )}
        {invalid && <p className="text-xs text-destructive">Enter a value between $0 and ${max.toFixed(0)}.</p>}
        <DialogFooter className="mt-2"><Button variant="ghost" className="btn-soft rounded-full" onClick={onClose}>Cancel</Button><Button disabled={invalid || n === user.creditBudgetUsd} className="btn-type rounded-full px-5" onClick={() => onSave(n)}>Save credit</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function relative(iso: string) {
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
  if (h < 1) return "just now";
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
}
