"use client";
/**
 * Onboarding / sign-in. A full-bleed stage: the selected teammate tracks the
 * pointer with skill icons orbiting it; a dock at the bottom switches teams;
 * the background colour morphs to the team. A glass card on the right carries
 * the Google step and then the details form. Playable demo chips stay.
 */
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Briefcase, Check, Phone, Play, Sparkles, User } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { UserType } from "@/shared/types";
import { COMPANY, USER_TYPES, USER_TYPE_ORDER, typeStyle } from "@/shared/user-types";
import { useStore } from "@/lib/store";
import { useHydrated } from "@/hooks/use-hydrated";
import { HeroMascot } from "@/components/onboarding/hero-mascot";
import { WordReveal } from "@/components/onboarding/word-reveal";
import { DEMOS } from "@/components/onboarding/demo";
import { GoogleDialog, GoogleG } from "@/components/auth/google-dialog";
import { GoogleButton } from "@/components/auth/google-button";
import { Mascot } from "@/components/mascot/mascot";
import { Markdown } from "@/components/chat/markdown";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/text-field";
import { Icon3D } from "@/components/shared/icon3d";

/** Until the Google client allows this origin, the button opens the test-account picker. */
const MOCK_SIGNIN = process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "off";

export default function SignupPage() {
  return <Suspense fallback={null}><SignupInner /></Suspense>;
}

function SignupInner() {
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const reduce = useReducedMotion();
  const pending = useStore((s) => s.pendingSignup);
  const typeSettings = useStore((s) => s.typeSettings);
  const signInGoogle = useStore((s) => s.signInGoogle);
  const signInDev = useStore((s) => s.signInDev);
  const submitDetails = useStore((s) => s.submitDetails);
  const forced = useStore((s) => s.forcedLogoutNotice);
  const clearForced = useStore((s) => s.clearForcedLogoutNotice);

  const paramType = params.get("type") as UserType | null;
  const [picked, setPicked] = useState<UserType>(paramType && USER_TYPES[paramType] ? paramType : "founder");
  const [googleOpen, setGoogleOpen] = useState(false);
  const [demo, setDemo] = useState<number | null>(null);
  const step: 1 | 3 = pending?.email ? 3 : 1;
  const type: UserType = step === 3 ? pending!.type : picked;
  const meta = USER_TYPES[type];
  const skills = useMemo(() => typeSettings[type].skills.filter((k) => k.enabled), [typeSettings, type]);

  useEffect(() => {
    if (!hydrated) return;
    if (params.get("off")) toast.error("Your access has been switched off. Contact an admin if this is a mistake.");
    if (params.get("rejected")) toast.error("Your request was not approved. You can sign up again with the correct team.");
    if (forced) { toast.warning("You were signed out because an admin switched your access off."); clearForced(); }
  }, [hydrated, params, forced, clearForced]);

  // Keyboard: ← → switch teams on step 1.
  useEffect(() => {
    if (step !== 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      const i = USER_TYPE_ORDER.indexOf(picked);
      setPicked(USER_TYPE_ORDER[(i + (e.key === "ArrowRight" ? 1 : USER_TYPE_ORDER.length - 1)) % USER_TYPE_ORDER.length]);
      setDemo(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked, step]);

  async function handleGooglePick(email: string, name: string) {
    setGoogleOpen(false);
    try { handleOutcome((await signInDev(email, name, type)).outcome); } catch (e) { toast.error(e instanceof Error ? e.message : "Sign-in failed"); }
  }
  async function handleGoogleCredential(credential: string) {
    try { handleOutcome((await signInGoogle(credential, type)).outcome); } catch (e) { toast.error(e instanceof Error ? e.message : "Sign-in failed"); }
  }
  function handleOutcome(outcome: string) {
    switch (outcome) {
      case "wrong-domain": toast.error(`Only @${COMPANY.allowedDomain} Google accounts can use NUPI AI.`); break;
      case "existing": toast.success("Welcome back"); router.push("/chat"); break;
      case "pending": router.push("/waiting"); break;
      case "switched-off": toast.error("Your access has been switched off. Contact an admin if this is a mistake."); break;
      case "rejected": toast.error("Your previous request was not approved. Pick a team and sign up again."); break;
      case "new": break;
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip bg-background lg:h-dvh lg:overflow-hidden" style={typeStyle(type)}>
      {/* Morphing backdrop */}
      <motion.div aria-hidden className="pointer-events-none absolute inset-0" animate={{ background: `radial-gradient(70% 60% at 30% 35%, color-mix(in oklch, var(--type) 24%, transparent), transparent 70%), radial-gradient(40% 40% at 85% 85%, color-mix(in oklch, var(--type) 14%, transparent), transparent 70%)` }} transition={{ duration: 0.9 }} />
      <div className="dots pointer-events-none absolute inset-0 opacity-70 [mask-image:radial-gradient(70%_60%_at_30%_40%,black,transparent)]" />
      <div className="grain pointer-events-none absolute inset-0" />
      {/* Drifting blobs */}
      {!reduce && [0, 1, 2].map((i) => (
        <motion.div key={i} aria-hidden className="pointer-events-none absolute rounded-full bg-type/15 blur-3xl" style={{ width: 260 + i * 80, height: 260 + i * 80, left: `${[8, 60, 75][i]}%`, top: `${[60, 10, 65][i]}%` }} animate={{ x: [0, 30, -20, 0], y: [0, -25, 15, 0] }} transition={{ duration: 18 + i * 6, repeat: Infinity, ease: "easeInOut" }} />
      ))}

      <header className="relative z-20 mx-auto flex w-full max-w-[1400px] shrink-0 items-center justify-between px-5 py-4 sm:px-8">
        <Link href="/"><Logo size={34} className="text-xl" /></Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-[1400px] flex-1 gap-6 px-5 pb-6 sm:px-8 lg:min-h-0 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-10 lg:pb-2">
        {/* Stage */}
        <section className="relative flex flex-col items-center pt-2 text-center lg:items-start lg:pl-2 lg:text-left">
          <div className="relative -mb-2 lg:-ml-4 lg:-mt-4">
            <div className="sm:hidden"><HeroMascot type={type} skills={skills} pose={demo !== null ? "thinking" : "wave"} size={190} /></div>
            <div className="hidden sm:block"><HeroMascot type={type} skills={skills} pose={demo !== null ? "thinking" : "wave"} size={240} /></div>
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={type} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="relative">
              <span className="inline-flex items-center gap-2 rounded-full border border-type/25 bg-type-soft px-3 py-1 text-xs font-semibold text-type"><span className="size-1.5 rounded-full bg-type" /> {meta.label} teammate</span>
              <h1 className="mt-2 font-display text-5xl font-extrabold leading-[1.02] tracking-tight sm:text-[56px]">
                <WordReveal text={`Hi, I'm ${meta.mascot}.`} />
              </h1>
              <p className="mt-3 max-w-md text-lg text-muted-foreground"><WordReveal text={`${meta.tagline} ${meta.personality}, and ready when you are.`} delay={0.25} /></p>
            </motion.div>
          </AnimatePresence>

          {/* Demo: conversation above, chips below (keeps clear of the dock) */}
          <AnimatePresence>
            {demo !== null && <DemoBubble key={`${type}-${demo}`} type={type} index={demo} onDone={() => {}} />}
          </AnimatePresence>
          <div className="mt-5 flex flex-wrap justify-center gap-2 lg:justify-start">
            {DEMOS[type].map((d, i) => (
              <motion.button key={d.chip} type="button" whileTap={{ scale: 0.96 }} onClick={() => setDemo(demo === i ? null : i)} className={cn("inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium", demo === i ? "btn-type" : "btn-soft text-foreground/90")}>
                {demo === i ? <Sparkles className="size-3.5" /> : <Play className="size-3.5 text-type" />} {d.chip}
              </motion.button>
            ))}
          </div>
        </section>

        {/* Card */}
        <motion.section layout className="glass relative rounded-[32px] p-6 sm:p-7" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
          <Stepper step={step} />
          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div key="pick" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.3 }} className="mt-5">
                <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Join as {meta.label}</h2>
                <p className="mt-1.5 text-sm text-muted-foreground">Choose your team in the dock below, then sign in with your {COMPANY.allowedDomain} Google account. An admin approves exactly what you choose and assigns your monthly credit.</p>
                <ul className="mt-5 grid gap-2">
                  {skills.slice(0, 3).map((s, i) => (
                    <motion.li key={s.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.06 }} className="flex items-center gap-3 rounded-2xl bg-card/70 px-3 py-2.5 ring-1 ring-border/70">
                      <Icon3D name={s.icon} size={28} />
                      <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{s.name}</span><span className="block truncate text-xs text-muted-foreground">{s.description}</span></span>
                      <code className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">/{s.slug}</code>
                    </motion.li>
                  ))}
                  <li className="px-1 text-xs text-muted-foreground">+ {Math.max(0, skills.length - 3)} more skills, and anything else you ask.</li>
                </ul>
                {MOCK_SIGNIN || params.get("mock") ? (
                  <Button size="lg" onClick={() => setGoogleOpen(true)} className="btn-type mt-6 h-14 w-full rounded-2xl text-[15px] font-semibold">
                    <span className="grid size-8 place-items-center rounded-full bg-white shadow-sm"><GoogleG /></span>
                    Continue with Google
                    <ArrowRight className="ml-auto size-4" />
                  </Button>
                ) : (
                  <GoogleButton
                    className="mt-6"
                    type={type}
                    onCredential={handleGoogleCredential}
                    onError={(m) => toast.error(m)}
                  />
                )}
                <p className="mt-3 text-center text-[11px] text-muted-foreground">Only @{COMPANY.allowedDomain} Google accounts. Every account is approved by an admin before first use.</p>
              </motion.div>
            ) : (
              <motion.div key="details" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.3 }} className="mt-5">
                <DetailsStep type={pending!.type} email={pending!.email} suggestedName={pending!.suggestedName} onBack={() => useStore.setState({ pendingSignup: null })} onSubmit={(d) => { submitDetails(d).then(() => router.push("/waiting")).catch((e) => toast.error(e instanceof Error ? e.message : "Could not save")); }} />
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>
      </main>

      {/* Team dock */}
      {step === 1 && (
        <motion.nav initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3, duration: 0.7, ease: [0.16, 1, 0.3, 1] }} className="relative z-30 flex shrink-0 justify-center px-3 pb-4 pt-2" aria-label="Choose your team">
          <div className="glass flex items-end gap-1 rounded-[28px] px-2 py-2 sm:gap-2 sm:px-3">
            {USER_TYPE_ORDER.map((t) => {
              const on = t === type;
              return (
                <motion.button key={t} type="button" onClick={() => { setPicked(t); setDemo(null); }} style={typeStyle(t)} whileHover={{ y: -8, scale: 1.08 }} whileTap={{ scale: 0.95 }} className="group relative flex flex-col items-center rounded-2xl px-1.5 pb-1 pt-1 outline-none focus-visible:ring-4 focus-visible:ring-type/30 sm:px-2" aria-pressed={on} aria-label={`${USER_TYPES[t].label} — ${USER_TYPES[t].mascot}`}>
                  {on && <motion.span layoutId="dock-pill" className="absolute inset-0 rounded-2xl bg-type-soft ring-1 ring-type/30" transition={{ type: "spring", stiffness: 350, damping: 30 }} />}
                  <span className="relative"><Mascot type={t} size={on ? 56 : 46} pose="still" halo={false} /></span>
                  <span className={cn("relative mt-0.5 text-[10px] font-semibold sm:text-[11px]", on ? "text-type" : "text-muted-foreground group-hover:text-foreground")}>{USER_TYPES[t].label}</span>
                  <span className={cn("relative mt-0.5 size-1 rounded-full bg-type transition-opacity", on ? "opacity-100" : "opacity-0")} />
                </motion.button>
              );
            })}
          </div>
        </motion.nav>
      )}

      <GoogleDialog open={googleOpen} onOpenChange={setGoogleOpen} onPick={handleGooglePick} />
    </div>
  );
}

function DemoBubble({ type, index, onDone }: { type: UserType; index: number; onDone: () => void }) {
  const d = DEMOS[type][index];
  const reduce = useReducedMotion();
  const [typed, setTyped] = useState("");
  const [reply, setReply] = useState("");
  const [phase, setPhase] = useState<"typing" | "thinking" | "replying" | "done">("typing");
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
    if (reduce) { later(() => { setTyped(d.prompt); setReply(d.reply); setPhase("done"); onDone(); }, 0); return () => timers.forEach(clearTimeout); }
    d.prompt.split("").forEach((_, k) => later(() => setTyped(d.prompt.slice(0, k + 1)), 16 * k));
    const t1 = 16 * d.prompt.length + 250;
    later(() => setPhase("thinking"), t1);
    const tokens = d.reply.match(/\S+\s*/g) ?? [d.reply];
    later(() => setPhase("replying"), t1 + 700);
    tokens.forEach((_, k) => later(() => setReply(tokens.slice(0, k + 1).join("")), t1 + 700 + 42 * k));
    later(() => { setPhase("done"); onDone(); }, t1 + 700 + 42 * tokens.length);
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <motion.div initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} className="mt-4 w-full max-w-md space-y-2 text-left lg:absolute lg:left-[58%] lg:top-4 lg:mt-0 lg:w-[300px]">
      <div className="flex justify-end"><div className="max-w-[88%] rounded-2xl rounded-br-md bg-type-tint px-3.5 py-2 text-sm ring-1 ring-type/15">{typed}{phase === "typing" && <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-foreground/70" />}</div></div>
      {phase !== "typing" && (
        <div className="surface rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm">
          {phase === "thinking" ? <div className="flex h-5 items-center gap-1">{[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-type/70" style={{ animationDelay: `${i * 0.15}s` }} />)}</div>
            : <div className={cn(phase === "replying" && "cursor-blink")}><Markdown content={reply} className="text-sm [&_table]:text-xs" /></div>}
        </div>
      )}
    </motion.div>
  );
}

function Stepper({ step }: { step: 1 | 3 }) {
  const steps = ["Choose your team", "Sign in with Google", "A few details"];
  const current = step === 1 ? 0 : 2;
  return (
    <ol className="flex items-center gap-2 text-xs font-medium">
      {steps.map((label, i) => {
        const done = i < current, on = i === current;
        return (
          <li key={label} className="flex items-center gap-2">
            <span className={cn("grid size-6 place-items-center rounded-full border text-[11px] transition", done ? "border-type bg-type text-white" : on ? "border-type text-type" : "border-border text-muted-foreground")}>{done ? <Check className="size-3" /> : i + 1}</span>
            <span className={cn("hidden sm:inline", on ? "text-foreground" : "text-muted-foreground")}>{label}</span>
            {i < steps.length - 1 && <span className="mx-1 h-px w-6 bg-border sm:w-8" />}
          </li>
        );
      })}
    </ol>
  );
}

function DetailsStep({ type, email, suggestedName, onBack, onSubmit }: { type: UserType; email: string; suggestedName: string; onBack: () => void; onSubmit: (d: { fullName: string; jobTitle: string; phone: string; reason: string }) => void }) {
  const [fullName, setFullName] = useState(suggestedName);
  const [jobTitle, setJobTitle] = useState("");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const errs = {
    fullName: touched && fullName.trim().length < 2 ? "Please enter your full name." : undefined,
    jobTitle: touched && jobTitle.trim().length < 2 ? "What is your role?" : undefined,
    reason: touched && reason.trim().length < 4 ? "One line is enough." : undefined,
  };
  const valid = fullName.trim().length > 1 && jobTitle.trim().length > 1 && reason.trim().length > 3;
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); setTouched(true); if (valid) onSubmit({ fullName: fullName.trim(), jobTitle: jobTitle.trim(), phone: phone.trim(), reason: reason.trim() }); }}>
      <div>
        <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">Almost there</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">Joining as <span className="font-semibold text-type">{USER_TYPES[type].label}</span> with <span className="font-medium text-foreground">{email}</span>. An admin sees exactly this.</p>
      </div>
      <div className="grid gap-4">
        <TextField label="Full name" required value={fullName} onChange={(e) => setFullName(e.target.value)} error={errs.fullName} leading={<User className="size-4" />} autoComplete="name" />
        <TextField label="Job title" required value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="e.g. Legal Counsel" error={errs.jobTitle} leading={<Briefcase className="size-4" />} />
        <TextField label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 …" inputMode="tel" leading={<Phone className="size-4" />} hint="Optional. Helps the admin reach you if something is unclear." />
        <TextArea label="Why do you need NUPI AI?" required rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Contract reviews and compliance checklists" error={errs.reason} />
      </div>
      <div className="flex items-center gap-2 pt-1">
        <Button type="button" variant="ghost" className="btn-soft rounded-full" onClick={onBack}><ArrowLeft data-icon="inline-start" /> Back</Button>
        <Button type="submit" className="btn-type ml-auto h-12 rounded-full px-6 font-semibold">Request access <ArrowRight data-icon="inline-end" /></Button>
      </div>
    </form>
  );
}
