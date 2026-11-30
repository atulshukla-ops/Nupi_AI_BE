"use client";
/** Personal settings: instructions, theme, log out everywhere. */
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LogOut, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Guard } from "@/components/shared/guard";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useStore } from "@/lib/store";
import { MODELS, USER_TYPES, typeStyle } from "@/shared/user-types";
import { Mascot } from "@/components/mascot/mascot";
import { Logo } from "@/components/shared/logo";
import { TypeBadge } from "@/components/shared/type-badge";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/theme-toggle";

import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export default function SettingsPage() {
  return (
    <Guard require="approved">
      <Inner />
    </Guard>
  );
}

function Inner() {
  const user = useCurrentUser()!;
  const router = useRouter();
  const updateUser = useStore((s) => s.updateUser);
  const signOutEverywhere = useStore((s) => s.signOutEverywhere);
  const settings = useStore((s) => s.typeSettings[user.type]);
  const [instr, setInstr] = useState(user.personalInstructions);
  const { theme, setTheme } = useTheme();

  return (
    <div className="min-h-dvh bg-background" style={typeStyle(user.type)}>
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
        <Link href="/"><Logo size={32} className="text-lg" /></Link>
        <div className="flex items-center gap-1"><ThemeToggle className="rounded-full" /><Button asChild variant="ghost" className="btn-soft rounded-full"><Link href="/chat"><ArrowLeft data-icon="inline-start" /> Back to chat</Link></Button></div>
      </header>
      <main className="mx-auto max-w-3xl space-y-5 px-5 pb-20">
        <section className="surface flex items-center gap-4 rounded-3xl border p-6">
          <Mascot type={user.type} size={64} />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold tracking-tight">{user.fullName}</h1>
            <p className="truncate text-sm text-muted-foreground">{user.email} · {user.jobTitle}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <TypeBadge type={user.type} />
              <span className="rounded-full border bg-card px-2.5 py-0.5 text-xs text-muted-foreground">Default model · {MODELS[settings.defaultModel].short}</span>
            </div>
          </div>
        </section>

        <section className="surface rounded-3xl border p-6">
          <h2 className="font-semibold">Personal instructions</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Optional preferences added on top of the {USER_TYPES[user.type].label} instructions. For example: &ldquo;Keep replies under 200 words&rdquo; or &ldquo;Use British spelling&rdquo;.
          </p>
          <Textarea value={instr} onChange={(e) => setInstr(e.target.value)} rows={4} className="mt-3" placeholder="How should your teammate adapt to you?" />
          <div className="mt-3 flex justify-end">
            <Button size="sm" className="btn-type rounded-full px-4" onClick={() => { updateUser(user.id, { personalInstructions: instr }); toast.success("Saved"); }}>Save</Button>
          </div>
        </section>

        <section className="surface rounded-3xl border p-6">
          <h2 className="font-semibold">Appearance</h2>
          <p className="mt-1 text-sm text-muted-foreground">Dark is the default. Switch any time.</p>
          <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Theme">
            {([["dark", "Dark", Moon], ["light", "Light", Sun]] as const).map(([v, label, Icon]) => (
              <button key={v} role="radio" aria-checked={(theme ?? "dark") === v} onClick={() => setTheme(v)} className={cn("btn-soft flex flex-col items-center gap-1.5 rounded-2xl p-3 text-sm", (theme ?? "dark") === v && "ring-2 ring-type/40")}>
                <Icon className={cn("size-5", (theme ?? "dark") === v && "text-type")} /> {label}
              </button>
            ))}
          </div>
        </section>

        <section className="surface rounded-3xl border p-6">
          <h2 className="font-semibold">Sessions</h2>
          <p className="mt-1 text-sm text-muted-foreground">You stay signed in for 7 days on each device. Sign out everywhere if you lose a laptop or phone.</p>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" className="btn-soft mt-3 rounded-full"><LogOut data-icon="inline-start" /> Log out everywhere</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Log out on all devices?</AlertDialogTitle>
                <AlertDialogDescription>Every active session, including this one, will end. You can sign back in with Google at any time.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction className="btn-danger rounded-full" onClick={() => { signOutEverywhere(); toast.success("Signed out everywhere"); router.push("/signup"); }}>Log out everywhere</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </section>

        <div className="pb-2 text-center">
          <Label className="sr-only">Links</Label>
          <Link href="/privacy" className="text-xs text-muted-foreground underline-offset-4 hover:underline">How your data is handled</Link>
        </div>
      </main>
    </div>
  );
}
