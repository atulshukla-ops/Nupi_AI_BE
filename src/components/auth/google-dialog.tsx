"use client";
/**
 * Mock "Sign in with Google" account picker.
 * Lets the reviewer pick a seeded account or type any email; a non-company
 * domain is refused exactly as Supabase + Google Workspace restriction will.
 */
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { COMPANY, USER_TYPES } from "@/shared/user-types";
import type { UserType } from "@/shared/types";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPick: (email: string, name: string) => void;
}

interface PickerUser { email: string; fullName: string; type: UserType; status: string; isAdmin: boolean }

export function GoogleDialog({ open, onOpenChange, onPick }: Props) {
  const [users, setUsers] = useState<PickerUser[]>([]);
  useEffect(() => {
    if (!open) return;
    fetch("/api/auth/dev").then((r) => (r.ok ? r.json() : { users: [] })).then((j: { users: PickerUser[] }) => setUsers(j.users)).catch(() => setUsers([]));
  }, [open]);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return setErr("Enter a valid email address.");
    if (em.split("@")[1] !== COMPANY.allowedDomain) return setErr(`Only @${COMPANY.allowedDomain} accounts can sign in.`);
    onPick(em, name.trim() || em.split("@")[0].replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6">
          <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
            <GoogleG /> Sign in with Google <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide">mock</span>
          </div>
          <DialogTitle>Choose an account</DialogTitle>
          <DialogDescription>to continue to NUPI AI</DialogDescription>
        </DialogHeader>
        <div className="max-h-56 overflow-y-auto scroll-thin px-2 py-2">
          {users.map((u) => (
            <button
              key={u.email}
              type="button"
              onClick={() => onPick(u.email, u.fullName)}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-left transition hover:bg-muted"
            >
              <Avatar className="size-8"><AvatarFallback className="text-xs">{u.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("")}</AvatarFallback></Avatar>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">{u.fullName}</div>
                <div className="truncate text-xs text-muted-foreground">{u.email} · {USER_TYPES[u.type]?.label ?? u.type}{u.isAdmin ? " · Admin" : ""}{u.status !== "approved" ? ` · ${u.status}` : ""}</div>
              </div>
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-2 border-t bg-muted/40 px-6 py-4">
          <div className="text-xs font-medium text-muted-foreground">Use another account</div>
          <Input placeholder={`name@${COMPANY.allowedDomain}`} value={email} onChange={(e) => { setEmail(e.target.value); setErr(null); }} autoComplete="off" />
          <Input placeholder="Display name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
          {err && <p className="text-xs text-destructive">{err}</p>}
          <Button type="submit" className="w-full">Continue</Button>
          <p className="text-[11px] text-muted-foreground">Try a non-company address to see the domain restriction.</p>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function GoogleG({ className }: { className?: string }) {
  return (
    <svg className={className} width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.3l7.9 6.1C12.4 13.4 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.7 24c0-1.6.3-3.1.8-4.6l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-3.9-13.5-9.5l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}
