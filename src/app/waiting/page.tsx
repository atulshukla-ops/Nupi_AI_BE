"use client";
/**
 * Waiting for approval. The mascot holds the ticket; a timeline shows where the
 * request is; a small "while you wait" carousel previews the team's skills.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, Clock, LogOut, Mail, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Guard } from "@/components/shared/guard";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useStore } from "@/lib/store";
import { useShallow } from "zustand/react/shallow";
import { USER_TYPES, typeStyle } from "@/shared/user-types";
import { Mascot } from "@/components/mascot/mascot";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { TypeBadge } from "@/components/shared/type-badge";
import { Button } from "@/components/ui/button";

export default function WaitingPage() {
  return (
    <Guard require="pending">
      <WaitingInner />
    </Guard>
  );
}

function WaitingInner() {
  const user = useCurrentUser()!;
  const signOut = useStore((s) => s.signOut);
  const skills = useStore(useShallow((s) => s.typeSettings[user.type].skills.filter((k) => k.enabled)));
  const router = useRouter();
  const meta = USER_TYPES[user.type];
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((v) => (v + 1) % Math.max(1, skills.length)), 2800);
    return () => clearInterval(id);
  }, [skills.length]);

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-background" style={typeStyle(user.type)}>
      <div className="mesh-type pointer-events-none absolute inset-0" />
      <div className="grain pointer-events-none absolute inset-0" />
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <Logo size={34} className="text-xl" />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button variant="ghost" className="rounded-full" onClick={() => { signOut(); router.push("/signup"); }}><LogOut data-icon="inline-start" /> Sign out</Button>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-4 sm:px-8 lg:grid-cols-[1fr_1fr] lg:pt-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} className="relative flex flex-col items-center text-center lg:items-start lg:text-left">
          <div className="relative mb-4">
            <div aria-hidden className="absolute inset-x-6 bottom-4 h-12 rounded-[50%] bg-type/25 blur-2xl" />
            <Mascot type={user.type} pose="ticket" size={240} enter priority />
          </div>
          <TypeBadge type={user.type} size="md" />
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">You&apos;re on the list.</h1>
          <p className="mt-3 max-w-md text-lg text-muted-foreground">
            An admin will approve you shortly. {meta.mascot} is holding your ticket and will be the first to say hello.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <Button variant="ghost" className="btn-soft rounded-full" onClick={() => toast.info("Still pending. We'll email you the moment it changes.")}>
              <RefreshCw data-icon="inline-start" /> Check again
            </Button>
            <Button asChild variant="ghost" className="rounded-full"><Link href="/privacy">How your data is handled</Link></Button>
          </div>
        </motion.div>

        <div className="space-y-4">
          <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.1 }} className="surface-raised rounded-3xl p-6">
            <h2 className="font-bold">Where your request is</h2>
            <ol className="mt-4 space-y-4">
              <Step done icon={Check} title="Request sent" body={`${new Date(user.createdAt).toLocaleString()} · as ${meta.label}`} />
              <Step active icon={Clock} title="Admin review" body="An admin sees your name, email, role and reason, approves the team you chose and assigns your monthly credit." />
              <Step icon={Mail} title="Email on decision" body={`We will write to ${user.email}. Approved means you sign in and start chatting.`} />
            </ol>
          </motion.section>

          <motion.section initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.2 }} className="surface rounded-3xl p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">While you wait: your one-tap skills</h2>
              <span className="text-xs text-muted-foreground">{skills.length} ready</span>
            </div>
            <div className="relative mt-3 h-[88px] overflow-hidden">
              <AnimatePresence mode="wait">
                {skills[i] && (
                  <motion.div key={skills[i].id} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }} transition={{ duration: 0.35 }} className="flex items-start gap-3 rounded-2xl bg-type-tint p-3.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-type text-white shadow-sm"><Sparkles className="size-4" /></span>
                    <div className="min-w-0">
                      <div className="font-semibold">{skills[i].name}</div>
                      <div className="text-sm text-muted-foreground">{skills[i].description}</div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <div className="mt-2 flex gap-1">
              {skills.map((k, j) => <span key={k.id} className={`h-1 flex-1 rounded-full transition-colors ${j === i ? "bg-type" : "bg-border"}`} />)}
            </div>
          </motion.section>

          <div className="surface rounded-3xl p-5 text-sm">
            <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              <span className="text-muted-foreground">Name</span><span className="font-medium">{user.fullName}</span>
              <span className="text-muted-foreground">Email</span><span className="truncate">{user.email}</span>
              <span className="text-muted-foreground">Title</span><span>{user.jobTitle}</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function Step({ done, active, icon: Icon, title, body }: { done?: boolean; active?: boolean; icon: React.ComponentType<{ className?: string }>; title: string; body: string }) {
  return (
    <li className="flex gap-3">
      <span className="relative mt-0.5 grid size-8 shrink-0 place-items-center">
        {active && <span aria-hidden className="absolute inset-0 rounded-full bg-type/40" style={{ animation: "nupi-pulse-ring 1.8s ease-out infinite" }} />}
        <span className={`relative grid size-8 place-items-center rounded-full ${done ? "bg-type text-white" : active ? "bg-type-soft text-type ring-2 ring-type/40" : "bg-muted text-muted-foreground"}`}>
          <Icon className="size-4" />
        </span>
      </span>
      <div>
        <div className={`font-semibold ${!done && !active ? "text-muted-foreground" : ""}`}>{title}</div>
        <div className="text-sm text-muted-foreground">{body}</div>
      </div>
    </li>
  );
}
