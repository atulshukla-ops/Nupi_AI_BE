"use client";
/** Admin shell: left nav with the four admin pages; pending-count badge on Approvals. */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Icon3D } from "@/components/shared/icon3d";
import { cn } from "@/lib/utils";
import { Guard } from "@/components/shared/guard";
import { useBudgetTotals, usePendingCount } from "@/hooks/use-selectors";
import { useStore } from "@/lib/store";
import { useCurrentUser } from "@/hooks/use-current-user";
import { typeStyle } from "@/shared/user-types";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Mascot } from "@/components/mascot/mascot";
import { ThemeToggle } from "@/components/shared/theme-toggle";


const NAV = [
  { href: "/admin/approvals", label: "Approvals", icon: "checklist" },
  { href: "/admin/users", label: "Users by type", icon: "people" },
  { href: "/admin/credits", label: "Credit allocation", icon: "wallet" },
  { href: "/admin/usage", label: "Credit usage", icon: "bar" },
  { href: "/admin/types", label: "Type settings", icon: "gear" },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Guard require="admin">
      <Shell>{children}</Shell>
    </Guard>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const user = useCurrentUser()!;
  const pending = usePendingCount();
  const { allocated, credit } = useBudgetTotals();
  const myCredit = useStore((s) => s.users.find((u) => u.id === user.id)?.creditBudgetUsd ?? 0);
  const needsAllocation = allocated === 0;
  const needsOwnCredit = !needsAllocation && myCredit === 0;
  return (
    <div className="relative min-h-dvh bg-background" style={typeStyle(user.type)}>
      <div aria-hidden className="mesh-type pointer-events-none absolute inset-x-0 top-0 h-[480px] opacity-70" />
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/75 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link href="/"><Logo size={30} /></Link>
          <span className="rounded-full border border-type/20 bg-type-soft px-2.5 py-0.5 text-xs font-semibold text-type">Admin</span>
          <div className="ml-auto flex items-center gap-2"><ThemeToggle className="rounded-full" /><Mascot type={user.type} size={36} pose="still" halo={false} className="hidden sm:inline-grid" /><Button asChild variant="ghost" className="btn-soft rounded-full"><Link href="/chat"><ArrowLeft data-icon="inline-start" /> Back to chat</Link></Button></div>
        </div>
      </header>
      {(needsAllocation || needsOwnCredit) && (
        <div className="relative mx-auto mt-6 max-w-6xl px-4">
          <div className="surface-float flex flex-col gap-3 rounded-3xl p-5 sm:flex-row sm:items-center">
            <Mascot type={user.type} size={56} pose="wave" halo={false} className="shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="font-display text-lg font-bold">{needsAllocation ? "First things first: split the company credit across teams" : "Give yourself a monthly credit"}</div>
              <p className="text-sm text-muted-foreground">
                {needsAllocation
                  ? `Nobody can be approved until their team has a budget. Decide how the $${credit} a month is shared between the seven teams, then approve people within each team's share.`
                  : "Admins start with no credit so the pool is allocated deliberately. Set your own monthly credit under Users by type, within the Founders budget."}
              </p>
            </div>
            <Button asChild className="btn-type shrink-0 rounded-full px-5"><Link href={needsAllocation ? "/admin/credits" : "/admin/users"}>{needsAllocation ? "Allocate credit" : "Set my credit"}</Link></Button>
          </div>
        </div>
      )}
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 md:grid-cols-[220px_1fr]">
        <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label="Admin">
          {NAV.map(({ href, label, icon }) => {
            const on = pathname.startsWith(href);
            return (
              <Link key={href} href={href} className={cn("flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition", on ? "surface text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                <Icon3D name={icon} size={22} className={cn(!on && "opacity-70 saturate-50")} /> {label}
                {href === "/admin/approvals" && pending > 0 && <Badge className="btn-type ml-auto rounded-full border-0">{pending}</Badge>}
              </Link>
            );
          })}
        </nav>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
