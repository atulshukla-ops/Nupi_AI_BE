"use client";
/**
 * Home. Logged-in users go straight to chat (or waiting). Everyone else sees:
 * pill nav → hero with a live product window → skills marquee → bento features
 * → tilt team cards → CTA band → footer.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCurrentUser } from "@/hooks/use-current-user";
import type { UserType } from "@/shared/types";
import { COMPANY, MODELS, MODEL_ORDER, USER_TYPES, USER_TYPE_ORDER, typeStyle } from "@/shared/user-types";
import seed from "@/shared/seed/seed.json";
import { Splash } from "@/components/landing/splash";
import { ProductWindow } from "@/components/landing/product-window";
import { TiltCard } from "@/components/landing/tilt-card";
import { Magnetic } from "@/components/landing/magnetic";
import { WordReveal } from "@/components/onboarding/word-reveal";
import { Mascot } from "@/components/mascot/mascot";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { SkillIcon } from "@/components/chat/skill-icon";
import { Icon3D } from "@/components/shared/icon3d";
import { Button } from "@/components/ui/button";

const ALL_SKILLS = USER_TYPE_ORDER.flatMap((t) => (seed.types as Record<string, { skills: { slug: string; icon: string; name: string }[] }>)[t].skills.map((s) => ({ ...s, type: t })));

export default function HomePage() {
  const hydrated = useHydrated();
  const user = useCurrentUser();
  const router = useRouter();
  const reduce = useReducedMotion();
  const [team, setTeam] = useState<UserType>("founder");

  useEffect(() => {
    if (!hydrated || !user) return;
    router.replace(user.status === "pending" ? "/waiting" : "/chat");
  }, [hydrated, user, router]);

  const reveal = (d = 0) => ({
    initial: { opacity: 0, y: reduce ? 0 : 22 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-60px" },
    transition: { duration: 0.6, delay: d, ease: [0.16, 1, 0.3, 1] as const },
  });

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-background" style={typeStyle(team)}>
      <Splash />
      <div className="mesh pointer-events-none absolute inset-x-0 top-0 h-[1100px] opacity-90" />
      <div className="dots pointer-events-none absolute inset-x-0 top-0 h-[1100px] [mask-image:radial-gradient(60%_55%_at_50%_0%,black,transparent)]" />

      {/* Top bar */}
      <header className="sticky top-0 z-40 border-b border-border/50 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link href="/" className="shrink-0"><Logo size={32} className="text-lg" /></Link>
          <nav className="hidden items-center gap-1 rounded-full border border-border/60 bg-card/60 p-1 text-sm md:flex">
            {[["#teams", "Teammates"], ["#features", "Features"], ["/privacy", "Privacy"]].map(([h, l]) => (
              <a key={h} href={h} className="rounded-full px-4 py-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground">{l}</a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle className="rounded-full" />
            <Button asChild className="btn-brand h-10 rounded-full px-5 text-sm font-semibold"><Link href="/signup">Sign in <ArrowRight data-icon="inline-end" /></Link></Button>
          </div>
        </div>
      </header>

      {/* Hero: headline → product window → copy → buttons */}
      <section className="relative z-10 mx-auto max-w-7xl px-5 pb-6 pt-10 text-center sm:px-8 lg:pt-14">
        <h1 className="mx-auto max-w-4xl font-display text-[42px] font-extrabold leading-[1.04] tracking-tight sm:text-6xl lg:text-[68px]">
          <WordReveal text="Meet the teammate who" delay={0.1} />
          <br />
          <WordReveal text="already knows" delay={0.4} />{" "}
          <motion.span initial={{ opacity: 0, y: 24, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ delay: 0.75, duration: 0.9, ease: [0.16, 1, 0.3, 1] }} className="relative inline-block pb-1">
            <span className="text-gradient-animated">your job.</span>
            <svg aria-hidden viewBox="0 0 300 14" preserveAspectRatio="none" className="absolute -bottom-1 left-0 h-3 w-full text-brand/70">
              <motion.path d="M4 10 C 70 2, 150 2, 296 8" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ delay: 1.3, duration: 0.8, ease: "easeOut" }} />
            </svg>
          </motion.span>
        </h1>

        <motion.div initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 1, delay: 0.9, ease: [0.16, 1, 0.3, 1] }} className="relative mx-auto mt-10 max-w-3xl">
          <div aria-hidden className="absolute -inset-x-10 -top-10 h-72 rounded-full bg-type/20 blur-3xl transition-colors duration-700" />
          <ProductWindow onTeam={setTeam} />
          {[
            { t: "legal", cls: "-left-6 -top-10 xl:-left-28", s: 132, d: 0 },
            { t: "marketing", cls: "-right-6 -top-6 xl:-right-28", s: 124, d: 0.15 },
            { t: "finance", cls: "-bottom-6 -left-10 hidden xl:block xl:-left-36", s: 116, d: 0.3 },
            { t: "sales", cls: "-bottom-8 -right-10 hidden xl:block xl:-right-36", s: 120, d: 0.45 },
          ].map((m) => (
            <motion.div key={m.t} initial={{ opacity: 0, scale: 0.6, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: 1.5 + m.d, type: "spring", stiffness: 240, damping: 16 }} className={`pointer-events-none absolute hidden lg:block ${m.cls}`}>
              <Mascot type={m.t as UserType} size={m.s} pose="idle" />
            </motion.div>
          ))}
        </motion.div>

        <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 1.3 }} className="mx-auto mt-10 max-w-[600px] text-[17px] leading-relaxed text-muted-foreground">
          Seven characters, one per team, each carrying NUPI&apos;s playbook and a set of slash-command skills. Ask anything, get an answer in your team&apos;s context, and keep every chat private to you.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 1.4 }} className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Magnetic>
            <Button asChild size="lg" className="btn-brand shine h-12 rounded-full px-7 text-[15px]">
              <Link href="/signup">Get started <ArrowRight data-icon="inline-end" /></Link>
            </Button>
          </Magnetic>
          <Button asChild size="lg" variant="ghost" className="btn-soft h-12 rounded-full px-6 text-[15px]"><a href="#teams">Meet the teammates</a></Button>
        </motion.div>
      </section>

      {/* Skills marquee */}
      <section aria-label="Skills" className="relative z-10 py-8 [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)]">
        {[0, 1].map((row) => (
          <div key={row} className="mb-3 flex gap-3 whitespace-nowrap" style={{ animation: reduce ? undefined : `nupi-marquee ${row ? 70 : 58}s linear infinite ${row ? "reverse" : ""}` }}>
            {[...ALL_SKILLS, ...ALL_SKILLS].filter((_, k) => k % 2 === row).map((s, k) => (
              <span key={`${s.slug}-${k}`} style={typeStyle(s.type as UserType)} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border/70 bg-card px-3 py-1.5 text-xs font-medium shadow-xs">
                <SkillIcon name={s.icon} size={18} />
                <code className="text-muted-foreground">/{s.slug}</code>
              </span>
            ))}
          </div>
        ))}
      </section>

      {/* Teams */}
      <section id="teams" className="relative z-10 mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <motion.div {...reveal()} className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Pick your teammate</h2>
          <p className="mt-3 text-muted-foreground">Hover to meet them. Tap to start with that team selected.</p>
        </motion.div>
        <div className="mt-10 flex flex-wrap justify-center gap-4">
          {USER_TYPE_ORDER.map((t, i) => {
            const m = USER_TYPES[t];
            const skills = ALL_SKILLS.filter((s) => s.type === t).slice(0, 3);
            return (
              <motion.div key={t} {...reveal((i % 4) * 0.06)} style={typeStyle(t)} className="w-full sm:w-[calc(50%-8px)] lg:w-[calc(25%-12px)]">
                <TiltCard className="h-full rounded-3xl">
                  <Link href={`/signup?type=${t}`} className="surface relative flex h-full flex-col overflow-hidden rounded-3xl p-5 outline-none transition-shadow focus-visible:ring-4 focus-visible:ring-type/30 group-hover:shadow-md">
                    <div className="absolute inset-0 bg-type-tint opacity-0 transition-opacity group-hover:opacity-100" />
                    <div className="absolute -right-10 -top-10 size-40 rounded-full bg-type/15 blur-2xl" />
                    <div className="relative flex items-start justify-between">
                      <Mascot type={t} size={110} pose="still" className="transition-transform duration-500 group-hover:-translate-y-1.5 group-hover:rotate-[-3deg]" />
                      <span className="rounded-full border border-type/20 bg-type-soft px-2.5 py-1 text-xs font-semibold text-type">{m.label}</span>
                    </div>
                    <div className="relative mt-3">
                      <div className="font-display text-2xl font-extrabold">{m.mascot}</div>
                      <p className="mt-1 text-sm text-muted-foreground">{m.tagline}</p>
                    </div>
                    <div className="relative mt-4 flex flex-wrap gap-1.5">
                      {skills.map((s) => <span key={s.slug} className="inline-flex items-center gap-1 rounded-full bg-card px-2 py-1 text-[11px] text-muted-foreground ring-1 ring-border/70"><SkillIcon name={s.icon} size={14} />/{s.slug}</span>)}
                    </div>
                    <span className="relative mt-4 inline-flex items-center gap-1 text-sm font-semibold text-type">Start as {m.label} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" /></span>
                  </Link>
                </TiltCard>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Bento */}
      <section id="features" className="relative z-10 mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <motion.div {...reveal()} className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Everything your team needs. Nothing it doesn&apos;t.</h2>
          <p className="mt-3 text-muted-foreground">Built around how NUPI works, on credits we already have.</p>
        </motion.div>
        <div className="mt-10 grid gap-4 md:grid-cols-6">
          <Bento {...reveal(0)} className="md:col-span-4" icon="book" title="A playbook per team" body="Every reply carries your team's hidden instructions: tone, must-dos, never-dos and NUPI product facts. Even 'reply to this email' comes back in context.">
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {(["legal", "sales"] as const).map((t) => (
                <div key={t} style={typeStyle(t)} className="rounded-2xl border border-border/70 bg-card/70 p-3 text-left text-xs">
                  <div className="mb-1 flex items-center gap-2 font-semibold"><Mascot type={t} size={22} pose="still" halo={false} /> {USER_TYPES[t].mascot} · {USER_TYPES[t].label}</div>
                  <p className="line-clamp-3 text-muted-foreground">{(seed.types as Record<string, { systemPrompt: string }>)[t].systemPrompt.split("\n\n")[1]}</p>
                </div>
              ))}
            </div>
          </Bento>
          <Bento {...reveal(0.05)} className="md:col-span-2" icon="key" title="Slash commands" body="Type / and your team's skills appear. One keystroke to run a contract review or a cold email.">
            <div className="mt-4 space-y-1.5 text-left text-xs">
              {ALL_SKILLS.filter((s) => s.type === "legal").slice(0, 3).map((s) => (
                <div key={s.slug} style={typeStyle("legal")} className="flex items-center gap-2 rounded-xl border border-border/70 bg-card/70 px-2.5 py-2">
                  <SkillIcon name={s.icon} size={20} />
                  <span className="font-medium">{s.name}</span><code className="ml-auto text-muted-foreground">/{s.slug}</code>
                </div>
              ))}
            </div>
          </Bento>
          <Bento {...reveal(0.1)} className="md:col-span-2" icon="lock" title="Private by design" body="History is locked to its owner in the database. Admins see team usage, never content.">
            <ul className="mt-4 space-y-1.5 text-left text-xs text-muted-foreground">
              {["Row-level security on every table", "No training on your data", "Delete means delete"].map((l) => <li key={l} className="flex items-center gap-2"><Check className="size-3.5 text-brand" /> {l}</li>)}
            </ul>
          </Bento>
          <Bento {...reveal(0.15)} className="md:col-span-2" icon="bolt" title="Right model, right job" body="Pick the model that fits the task, per chat. Your team default is always one tap away.">
            <div className="mt-4 space-y-1.5 text-left text-xs">
              {MODEL_ORDER.slice(0, 3).map((m, k) => (
                <div key={m} className={cn("flex items-center gap-2 rounded-xl border px-2.5 py-2", k === 0 ? "border-brand/40 bg-brand/5" : "border-border/70 bg-card/70")}>
                  <Icon3D name={k === 0 ? "brain" : "bolt"} size={16} /><span className="font-medium">{MODELS[m].short}</span><span className="ml-auto text-muted-foreground">{MODELS[m].tier}</span>
                </div>
              ))}
            </div>
          </Bento>
          <Bento {...reveal(0.2)} className="md:col-span-2" icon="gauge" title="Budget guardrails" body={`$${COMPANY.monthlyCreditUsd} a month, shared. Banner at 80%, hard stop at 100%, ${COMPANY.dailyMessageCap} messages a day per person.`}>
            <div className="mt-4">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted"><motion.div initial={{ width: 0 }} whileInView={{ width: "62%" }} viewport={{ once: true }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} className="h-full rounded-full bg-gradient-to-r from-brand-2 to-brand" /></div>
              <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground"><span>$0</span><span>62% used</span><span>${COMPANY.monthlyCreditUsd}</span></div>
            </div>
          </Bento>
          <Bento {...reveal(0.25)} className="md:col-span-3" icon="toggle" title="Admin in four pages" body="Approve sign-ups, switch people off the day they leave, watch credit by team, edit prompts and skills. No code changes.">
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              {["Approvals", "Users by type", "Credit usage", "Type settings"].map((l) => <span key={l} className="rounded-full border border-border/70 bg-card/70 px-2.5 py-1 font-medium">{l}</span>)}
            </div>
          </Bento>
          <Bento {...reveal(0.3)} className="md:col-span-3" icon="bar" title="Feels instant" body="Word-by-word replies, stop, regenerate, edit, markdown with code copy, file uploads up to 20 MB. Nothing to learn.">
            <div className="mt-4 flex items-center gap-3 text-left text-xs">
              <Mascot type="qa" size={44} pose="thinking" halo={false} />
              <div className="cursor-blink rounded-2xl border border-border/70 bg-card/70 px-3 py-2 text-muted-foreground">Writing test cases for the refund flow</div>
            </div>
          </Bento>
        </div>
      </section>

      {/* CTA band */}
      <section className="relative z-10 mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <motion.div {...reveal()} className="relative overflow-hidden rounded-[36px] p-8 text-white sm:p-14" style={{ background: "linear-gradient(135deg, var(--brand) 0%, var(--brand-2) 60%, oklch(0.75 0.14 300) 100%)" }}>
          <div className="grain absolute inset-0 opacity-50" />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur"><ShieldCheck className="size-3.5" /> Admin-approved · company accounts only</div>
              <h2 className="mt-4 max-w-xl text-3xl font-extrabold tracking-tight sm:text-5xl">Ready when you are. So is your teammate.</h2>
              <p className="mt-3 max-w-lg text-white/85">Sign in with your NUPI Google account, pick your team, and an admin will let you in.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild size="lg" className="h-12 rounded-full bg-white px-6 text-base font-semibold !text-[oklch(0.22_0.03_265)] shadow-lg hover:bg-white/90"><Link href="/signup">Get started <ArrowRight data-icon="inline-end" /></Link></Button>
                <Button asChild size="lg" variant="ghost" className="h-12 rounded-full border border-white/30 px-6 text-base text-white hover:bg-white/10 hover:text-white"><Link href="/privacy">How your data is handled</Link></Button>
              </div>
            </div>
            <div className="mx-auto flex -space-x-8">
              {(["founder", "hr", "qa"] as const).map((t, i) => <Mascot key={t} type={t} size={128} pose={i === 1 ? "wave" : "idle"} halo={false} className="drop-shadow-2xl" />)}
            </div>
          </div>
        </motion.div>
      </section>

      <footer className="relative z-10 mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 py-10 text-xs text-muted-foreground sm:flex-row sm:px-8">
        <Logo size={22} className="text-sm" />
        <Link href="/privacy" className="hover:text-foreground">How your data is handled</Link>
      </footer>
    </div>
  );
}

function Bento({ icon, title, body, children, className, ...motionProps }: { icon: string; title: string; body: string; children?: React.ReactNode; className?: string } & Record<string, unknown>) {
  return (
    <motion.div {...(motionProps as object)} className={cn("surface lift relative overflow-hidden rounded-3xl p-6 text-left", className)}>
      <span className="grid size-12 place-items-center rounded-2xl bg-brand/10"><Icon3D name={icon} size={30} /></span>
      <h3 className="mt-4 text-lg font-bold">{title}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
      {children}
    </motion.div>
  );
}
