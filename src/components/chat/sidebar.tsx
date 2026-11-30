"use client";
/**
 * Left rail: brand + team chip, New chat (⌘N), search (⌘K), grouped history
 * with hover actions, Admin link, and a footer card with the user's mascot and
 * the team's share of this month's credit.
 */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  CircleHelp, LogOut, MessageSquare, MoreHorizontal, Pencil, Pin, PinOff, Plus, Search, Settings, ShieldCheck, Trash2, X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { useMonthlyCredit, usePendingCount, useUsage, useUserChats } from "@/hooks/use-selectors";
import { useCurrentUser } from "@/hooks/use-current-user";
import { USER_TYPES } from "@/shared/user-types";
import type { Chat } from "@/shared/types";
import { Logo } from "@/components/shared/logo";
import { Mascot } from "@/components/mascot/mascot";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useTour } from "./tour";
import { useTheme } from "next-themes";
import { Moon, Sun } from "lucide-react";

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const user = useCurrentUser()!;
  const router = useRouter();
  const pathname = usePathname();
  const params = useParams<{ id?: string }>();
  const chats = useUserChats(user.id);
  const pendingAll = usePendingCount();
  const isAdmin = user.isAdmin || user.isSubAdmin; // Founder admins and the sub-admins they appoint
  const pendingCount = isAdmin ? pendingAll : 0;
  const usage = useUsage();
  const credit = useMonthlyCredit();
  const renameChat = useStore((s) => s.renameChat);
  const togglePin = useStore((s) => s.togglePin);
  const deleteChat = useStore((s) => s.deleteChat);
  const signOut = useStore((s) => s.signOut);
  const messages = useStore((s) => s.messages);
  const meta = USER_TYPES[user.type];

  const { resolvedTheme, setTheme } = useTheme();
  const [q, setQ] = useState("");
  const [renaming, setRenaming] = useState<Chat | null>(null);
  const [deleting, setDeleting] = useState<Chat | null>(null);

  // Keyboard shortcuts: ⌘K focus search, ⌘N new chat.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); document.getElementById("chat-search")?.focus(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n") { e.preventDefault(); router.push("/chat"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return chats;
    return chats.filter((c) => c.title.toLowerCase().includes(needle) || messages.some((m) => m.chatId === c.id && m.content.toLowerCase().includes(needle)));
  }, [chats, messages, q]);
  const pinned = filtered.filter((c) => c.pinned);
  const groups = groupByDate(filtered.filter((c) => !c.pinned));
  const teamPct = credit ? Math.round((usage.byType[user.type] / credit) * 100) : 0;

  function go(href: string) { router.push(href); onNavigate?.(); }

  return (
    <aside className="relative flex h-full w-full flex-col bg-sidebar text-sidebar-foreground">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(100%_80%_at_20%_0%,color-mix(in_oklch,var(--type)_14%,transparent),transparent)]" />

      {/* Brand + team */}
      <div className="relative px-4 pb-2 pt-4">
        <Link href="/chat" onClick={onNavigate} className="inline-flex"><Logo size={30} className="text-[17px]" /></Link>
      </div>
      {/* Team identity card */}
      <div className="relative mx-3 mb-3 flex items-center gap-3 overflow-hidden rounded-2xl border border-type/20 bg-type-tint p-3">
        <div aria-hidden className="absolute -right-6 -top-6 size-24 rounded-full bg-type/15 blur-2xl" />
        <Mascot type={user.type} size={44} pose="still" halo={false} className="shrink-0" />
        <div className="min-w-0">
          <div className="truncate font-display text-sm font-bold">{meta.mascot}</div>
          <div className="truncate text-[11px] text-muted-foreground">{meta.label} teammate</div>
        </div>
        <span className="ml-auto size-2 shrink-0 rounded-full bg-type shadow-[0_0_0_4px_color-mix(in_oklch,var(--type)_22%,transparent)]" aria-label="Online" />
      </div>

      <div className="relative space-y-2.5 px-3 pb-3">
        <motion.button whileTap={{ scale: 0.98 }} onClick={() => go("/chat")} className="btn-type flex h-11 w-full items-center gap-2.5 rounded-xl px-3.5 text-sm font-semibold">
          <Plus className="size-4" strokeWidth={2.5} />
          New chat
          <kbd className="ml-auto rounded-md bg-black/25 px-1.5 py-0.5 font-sans text-[10px] font-medium text-white/90">⌘N</kbd>
        </motion.button>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input id="chat-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" className="field h-10 rounded-xl border-0 pl-9 pr-12 text-sm shadow-none" aria-label="Search chats" />
          {q ? (
            <button className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground" onClick={() => setQ("")} aria-label="Clear search"><X className="size-3.5" /></button>
          ) : (
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md border border-border/70 px-1.5 py-0.5 text-[10px] text-muted-foreground">⌘K</kbd>
          )}
        </div>
      </div>

      <nav className="scroll-thin relative flex-1 overflow-y-auto px-2 pb-2" aria-label="Chat history" data-tour="history">
        {chats.length === 0 && (
          <div className="mt-10 flex flex-col items-center gap-2 px-4 text-center text-xs text-muted-foreground">
            <Mascot type={user.type} size={96} pose="idle" />
            <p>No chats yet. {meta.mascot} is waiting.</p>
          </div>
        )}
        {chats.length > 0 && filtered.length === 0 && <p className="mt-8 px-4 text-center text-xs text-muted-foreground">Nothing matches “{q}”.</p>}
        {pinned.length > 0 && (
          <Group label="Pinned" icon={<Pin className="size-3" />}>
            {pinned.map((c) => <ChatRow key={c.id} chat={c} active={params?.id === c.id} onOpen={() => go(`/chat/${c.id}`)} onRename={() => setRenaming(c)} onPin={() => togglePin(c.id)} onDelete={() => setDeleting(c)} />)}
          </Group>
        )}
        {groups.map(([label, list]) => (
          <Group key={label} label={label}>
            {list.map((c) => <ChatRow key={c.id} chat={c} active={params?.id === c.id} onOpen={() => go(`/chat/${c.id}`)} onRename={() => setRenaming(c)} onPin={() => togglePin(c.id)} onDelete={() => setDeleting(c)} />)}
          </Group>
        ))}
      </nav>

      <div className="relative space-y-2 border-t border-border/60 bg-black/10 p-3">
        {isAdmin && (
          <Link href="/admin/approvals" onClick={onNavigate} className={cn("flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm font-medium transition hover:bg-sidebar-accent", pathname.startsWith("/admin") && "bg-sidebar-accent")}>
            <ShieldCheck className="size-4 text-type" />
            Admin console
            {pendingCount > 0 && <span className="ml-auto rounded-full bg-type px-2 py-0.5 text-[11px] font-bold text-background">{pendingCount}</span>}
          </Link>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-3 rounded-2xl border border-border/60 bg-card/70 p-2.5 text-left shadow-sm transition hover:bg-card">
              <Mascot type={user.type} size={38} pose="still" halo={false} className="shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{user.fullName}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{meta.mascot} · {user.isAdmin ? "Admin" : user.isSubAdmin ? "Sub-admin" : meta.label}</span>
              </span>
              <Ring pct={teamPct} />
              <MoreHorizontal className="size-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-60 rounded-2xl p-1.5">
            <div className="px-2.5 py-2 text-xs text-muted-foreground">{meta.plural} have used <span className="font-semibold text-foreground">{teamPct}%</span> of this month&apos;s credit.</div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setTheme(resolvedTheme === "light" ? "dark" : "light")}>{resolvedTheme === "light" ? <Moon /> : <Sun />} {resolvedTheme === "light" ? "Dark mode" : "Light mode"}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => go("/settings")}><Settings /> Settings</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { onNavigate?.(); useTour.getState().start(); }}><CircleHelp /> Replay the guide</DropdownMenuItem>
            <DropdownMenuItem onClick={() => go("/privacy")}><ShieldCheck /> How your data is handled</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => { signOut(); router.push("/signup"); }}><LogOut /> Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AlertDialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <AlertDialogContent className="rounded-3xl">
          <form onSubmit={(e) => { e.preventDefault(); const v = (new FormData(e.currentTarget).get("title") as string).trim(); if (renaming && v) renameChat(renaming.id, v); setRenaming(null); }}>
            <AlertDialogHeader><AlertDialogTitle>Rename chat</AlertDialogTitle><AlertDialogDescription>Give this chat a name you will recognise later.</AlertDialogDescription></AlertDialogHeader>
            <Input name="title" defaultValue={renaming?.title} className="field my-4 h-11 border-0" autoFocus maxLength={80} />
            <AlertDialogFooter><AlertDialogCancel type="button">Cancel</AlertDialogCancel><AlertDialogAction type="submit" className="btn-type">Save</AlertDialogAction></AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent className="rounded-3xl">
          <AlertDialogHeader><AlertDialogTitle>Delete “{deleting?.title}”?</AlertDialogTitle><AlertDialogDescription>This permanently removes the chat, its messages and any uploaded files. It cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => { if (!deleting) return; const wasOpen = params?.id === deleting.id; deleteChat(deleting.id); setDeleting(null); toast.success("Chat deleted"); if (wasOpen) router.push("/chat"); }}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 9, c = 2 * Math.PI * r;
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" className="shrink-0 -rotate-90" aria-label={`${pct}% of credit used by your team`}>
      <circle cx="13" cy="13" r={r} fill="none" stroke="var(--border)" strokeWidth="3" />
      <circle cx="13" cy="13" r={r} fill="none" stroke="var(--type)" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, pct) / 100)} />
    </svg>
  );
}

function Group({ label, icon, children }: { label: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mb-2">
      <div className="flex items-center gap-1.5 px-3 pb-1.5 pt-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">{icon}{label}</div>
      <ul className="space-y-0.5">{children}</ul>
    </div>
  );
}

function ChatRow({ chat, active, onOpen, onRename, onPin, onDelete }: { chat: Chat; active: boolean; onOpen: () => void; onRename: () => void; onPin: () => void; onDelete: () => void }) {
  return (
    <li className={cn("group relative flex items-center rounded-xl text-sm transition", active ? "bg-type-soft ring-1 ring-type/20" : "hover:bg-sidebar-accent")}>
      {active && <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-type" />}
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left" title={chat.title}>
        <MessageSquare className={cn("size-3.5 shrink-0", active ? "text-type" : "text-muted-foreground/60")} />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{chat.title}</span>
          <span className="block text-[10px] text-muted-foreground/70">{relative(chat.updatedAt)}</span>
        </span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className={cn("mr-1 rounded-md p-1 text-muted-foreground opacity-0 transition hover:bg-background hover:text-foreground focus:opacity-100 group-hover:opacity-100", active && "opacity-100")} aria-label="Chat options"><MoreHorizontal className="size-4" /></button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-44 rounded-2xl">
          <DropdownMenuItem onClick={onRename}><Pencil /> Rename</DropdownMenuItem>
          <DropdownMenuItem onClick={onPin}>{chat.pinned ? <><PinOff /> Unpin</> : <><Pin /> Pin</>}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={onDelete}><Trash2 /> Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function relative(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d}d ago`;
}

function groupByDate(chats: Chat[]): [string, Chat[]][] {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today.getTime() - 86400000);
  const week = new Date(today.getTime() - 6 * 86400000);
  const month = new Date(today.getTime() - 29 * 86400000);
  const buckets: Record<string, Chat[]> = { Today: [], Yesterday: [], "Previous 7 days": [], "Previous 30 days": [], Older: [] };
  for (const c of chats) {
    const d = new Date(c.updatedAt);
    if (d >= today) buckets.Today.push(c);
    else if (d >= yesterday) buckets.Yesterday.push(c);
    else if (d >= week) buckets["Previous 7 days"].push(c);
    else if (d >= month) buckets["Previous 30 days"].push(c);
    else buckets.Older.push(c);
  }
  return Object.entries(buckets).filter(([, l]) => l.length > 0);
}

export function initials(name: string) {
  return name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}
