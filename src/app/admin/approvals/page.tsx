"use client";
/**
 * Approvals. Every account waits here after its first sign-in. Approving opens
 * a dialog to assign a monthly credit that must fit inside what the person's
 * team still has unassigned. The team they chose is never changed here.
 */
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowRight, Check, Clock, Mail, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { usePendingUsers, useTeamAllocation } from "@/hooks/use-selectors";
import type { User } from "@/shared/types";
import { USER_TYPES, typeStyle } from "@/shared/user-types";
import { cn } from "@/lib/utils";
import { TypeBadge } from "@/components/shared/type-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Icon3D } from "@/components/shared/icon3d";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export default function ApprovalsPage() {
  const pending = usePendingUsers();
  const reject = useStore((s) => s.rejectUser);
  const [approving, setApproving] = useState<User | null>(null);
  const [rejecting, setRejecting] = useState<User | null>(null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">Approvals</h1>
          <p className="text-sm text-muted-foreground">Every account waits here after its first Google sign-in. Approve with a monthly credit from the team&apos;s budget.</p>
        </div>
        {pending.length > 0 && <span className="rounded-full bg-type-soft px-3 py-1 text-xs font-semibold text-type">{pending.length} waiting</span>}
      </div>

      {pending.length === 0 ? (
        <div className="surface flex flex-col items-center gap-3 rounded-3xl p-12 text-center">
          <Icon3D name="hourglass" size={64} />
          <div className="font-display text-lg font-bold">All caught up</div>
          <p className="max-w-sm text-sm text-muted-foreground">No pending requests. New sign-ins appear here with a badge in the sidebar.</p>
        </div>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {pending.map((u, i) => (
            <motion.li key={u.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="surface-raised relative overflow-hidden rounded-3xl p-5" style={typeStyle(u.type)}>
              <div className="absolute -right-12 -top-12 size-40 rounded-full bg-type/12 blur-3xl" />
              <div className="relative flex items-start gap-4">
                <UserAvatar user={u} size={56} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2"><span className="font-display text-lg font-bold">{u.fullName}</span><TypeBadge type={u.type} /></div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1"><Mail className="size-3" /> {u.email}</span>
                    {u.phone && <span className="inline-flex items-center gap-1"><Phone className="size-3" /> {u.phone}</span>}
                    <span className="inline-flex items-center gap-1"><Clock className="size-3" /> {relative(u.createdAt)}</span>
                  </div>
                </div>
              </div>
              <div className="relative mt-4 grid gap-2 rounded-2xl bg-card/70 p-3.5 text-sm ring-1 ring-border/70">
                <div><span className="text-xs text-muted-foreground">Job title</span><div className="font-medium">{u.jobTitle}</div></div>
                <div><span className="text-xs text-muted-foreground">Why they need it</span><div>{u.reason}</div></div>
              </div>
              <TeamLine type={u.type} />
              <div className="relative mt-4 flex gap-2">
                <button onClick={() => setApproving(u)} className="btn-type inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-sm font-semibold"><Check className="size-4" /> Approve &amp; assign credit <ArrowRight className="size-4 opacity-70" /></button>
                <button onClick={() => setRejecting(u)} className="btn-soft inline-flex h-12 items-center justify-center gap-2 rounded-2xl px-4 text-sm font-semibold"><X className="size-4" /> Reject</button>
              </div>
            </motion.li>
          ))}
        </ul>
      )}

      {approving && <ApproveDialog user={approving} onClose={() => setApproving(null)} />}

      <AlertDialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <AlertDialogContent className="max-w-md">
          <div className="flex items-start gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-destructive/10 text-destructive"><X className="size-5" /></span>
            <AlertDialogHeader className="text-left"><AlertDialogTitle className="font-display text-xl">Reject {rejecting?.fullName}?</AlertDialogTitle><AlertDialogDescription>They get a polite email and can sign up again, for example with a different team.</AlertDialogDescription></AlertDialogHeader>
          </div>
          <AlertDialogFooter className="mt-2">
            <AlertDialogCancel className="btn-soft rounded-full border-0">Cancel</AlertDialogCancel>
            <AlertDialogAction className="btn-danger rounded-full px-5" onClick={() => { if (rejecting) { reject(rejecting.id); toast("Request rejected", { description: "Rejection email sent." }); } setRejecting(null); }}>Reject request</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function TeamLine({ type }: { type: User["type"] }) {
  const a = useTeamAllocation(type);
  const pct = a.budget ? Math.min(100, (a.assigned / a.budget) * 100) : 0;
  return (
    <div className="relative mt-3">
      <div className="flex justify-between text-[11px] text-muted-foreground"><span>{USER_TYPES[type].plural} budget ${a.budget}</span><span className={a.remaining > 0 ? "font-semibold text-type" : "font-semibold text-destructive"}>${a.remaining.toFixed(0)} left to assign</span></div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-type" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

function ApproveDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const approve = useStore((s) => s.approveUser);
  const a = useTeamAllocation(user.type);
  const suggested = Math.min(a.remaining, 20);
  const [amount, setAmount] = useState<string>(suggested > 0 ? String(suggested) : "0");
  const n = Number(amount);
  const invalid = !Number.isFinite(n) || n <= 0 || n > a.remaining;
  const meta = USER_TYPES[user.type];
  const presets = [5, 10, 20, 30].filter((p) => p <= a.remaining);
  const clamped = Math.min(a.remaining, Math.max(0, n || 0));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-lg" style={typeStyle(user.type)}>
        <div className="relative bg-type-tint px-6 pb-5 pt-6">
          <div className="absolute -right-10 -top-10 size-40 rounded-full bg-type/15 blur-3xl" />
          <div className="relative flex items-center gap-4">
            <UserAvatar user={user} size={56} />
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-2xl">Approve {user.fullName.split(" ")[0]}</DialogTitle>
              <DialogDescription>Joins as <span className="font-semibold text-type">{meta.label}</span>. Set their monthly credit from the {meta.plural} budget; you can change or pause it any time.</DialogDescription>
            </DialogHeader>
          </div>
        </div>
        <div className="space-y-5 px-6 pb-6 pt-5">
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-2xl bg-muted/60 p-3"><div className="text-muted-foreground">Team budget</div><div className="font-display text-lg font-bold">${a.budget}</div></div>
            <div className="rounded-2xl bg-muted/60 p-3"><div className="text-muted-foreground">Assigned</div><div className="font-display text-lg font-bold">${a.assigned.toFixed(0)}</div></div>
            <div className="rounded-2xl bg-type-soft p-3"><div className="text-muted-foreground">Left</div><div className="font-display text-lg font-bold text-type">${a.remaining.toFixed(0)}</div></div>
          </div>
          <div>
            <div className="field flex items-center gap-2 px-4">
              <span className="text-muted-foreground">$</span>
              <input type="number" min={1} max={a.remaining} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} className="h-14 w-full bg-transparent font-display text-3xl font-extrabold outline-none" aria-invalid={invalid} aria-label="Monthly credit" />
              <span className="text-xs text-muted-foreground">/ month</span>
            </div>
            <input type="range" min={0} max={Math.max(1, a.remaining)} step={1} value={clamped} onChange={(e) => setAmount(e.target.value)} className="range-type mt-3 w-full" style={{ ["--p" as string]: `${a.remaining ? (clamped / a.remaining) * 100 : 0}%` }} aria-label="Credit slider" />
            <div className="mt-3 flex flex-wrap gap-1.5">
              {presets.map((p) => <button key={p} type="button" onClick={() => setAmount(String(p))} className={cn("rounded-full px-3.5 py-1.5 text-xs font-semibold", Number(amount) === p ? "btn-type" : "btn-soft")}>${p}</button>)}
              {a.remaining > 0 && <button type="button" onClick={() => setAmount(String(a.remaining))} className="btn-soft rounded-full px-3.5 py-1.5 text-xs font-semibold">All ${a.remaining.toFixed(0)}</button>}
            </div>
            {invalid && <p className="mt-2 text-xs text-destructive">{a.remaining <= 0 ? `The ${meta.plural} budget is fully assigned. Raise it in Credit allocation or lower another member's credit first.` : `Enter an amount between $1 and $${a.remaining.toFixed(0)}.`}</p>}
          </div>
        </div>
        <DialogFooter className="border-t bg-muted/30 px-6 py-4">
          <Button variant="ghost" className="btn-soft rounded-full" onClick={onClose}>Cancel</Button>
          <Button disabled={invalid} className="btn-type h-11 rounded-full px-6 font-semibold" onClick={() => { approve(user.id, n); toast.success(`${user.fullName} approved with $${n}/month`, { description: "Approval email sent with the login link." }); onClose(); }}>
            <Check data-icon="inline-start" /> Approve with ${invalid ? "…" : n}
          </Button>
        </DialogFooter>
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
