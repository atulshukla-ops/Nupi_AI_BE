"use client";
/**
 * PROTOTYPE ONLY. A floating panel that lets the reviewer drive the mock
 * backend: switch the logged-in user, simulate the credit meter, reset data.
 * It is removed entirely when Supabase and real auth are wired in.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { FlaskConical, X } from "lucide-react";
import { useStore } from "@/lib/store";
import { useHydrated } from "@/hooks/use-hydrated";
import { USER_TYPES } from "@/shared/user-types";
import { useMonthlyCredit } from "@/hooks/use-selectors";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function ProtoPanel() {
  const [open, setOpen] = useState(false);
  const hydrated = useHydrated();
  const router = useRouter();
  const users = useStore((s) => s.users);
  const sessionUserId = useStore((s) => s.sessionUserId);
  const switchSession = useStore((s) => s.switchSession);
  const spendOverride = useStore((s) => s.spendOverrideUsd);
  const setSpendOverride = useStore((s) => s.setSpendOverride);
  const credit = useMonthlyCredit();

  if (!hydrated) return null;

  const pct = spendOverride === null ? "real" : String(Math.round((spendOverride / credit) * 100));

  return (
    <div className="fixed bottom-32 left-3 z-[60] md:bottom-4 md:left-4 print:hidden">
      {open ? (
        <div className="clay w-[300px] rounded-2xl border p-4 text-sm">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold">
              <FlaskConical className="size-4 text-type-founder" /> Prototype controls
            </div>
            <Button variant="ghost" size="icon-xs" onClick={() => setOpen(false)} aria-label="Close">
              <X />
            </Button>
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Act as</Label>
              <Select
                value={sessionUserId ?? "none"}
                onValueChange={(v) => {
                  const u = users.find((x) => x.id === v);
                  void switchSession(u ? u.email : null).then(() => {
                    if (!u) router.push("/signup");
                    else if (u.status === "pending") router.push("/waiting");
                    else router.push("/chat");
                  });
                }}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Logged out</SelectItem>
                  {users.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.fullName} · {USER_TYPES[u.type].label}
                      {u.isAdmin ? " · Admin" : ""}
                      {u.status !== "approved" ? ` · ${u.status}` : !u.active ? " · off" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Simulate monthly credit used</Label>
              <Select
                value={pct}
                onValueChange={(v) => setSpendOverride(v === "real" ? null : (Number(v) / 100) * credit)}
              >
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="real">Real (from mock usage)</SelectItem>
                  <SelectItem value="50">50% · admin email sent</SelectItem>
                  <SelectItem value="85">85% · warning banner</SelectItem>
                  <SelectItem value="100">100% · hard stop</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <p className="text-[11px] leading-snug text-muted-foreground">
              Test controls while Google sign-in is off. Act as any person in the database (admins see everyone).
            </p>
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          variant="outline"
          className="btn-soft gap-1.5 rounded-full border-0"
          onClick={() => setOpen(true)}
          aria-label="Open prototype controls"
        >
          <FlaskConical className="size-3.5 text-type-founder" /> <span className="hidden md:inline">Prototype</span>
        </Button>
      )}
    </div>
  );
}
