"use client";
/**
 * Guided tour for the chat screen, tailored to the user's team.
 * Steps spotlight real UI (data-tour attributes) with a speech card from the
 * mascot. The last step is playable: it sends a sample prompt through the
 * real composer so the person sees a streamed reply.
 */
import { useEffect, useLayoutEffect, useState } from "react";
import { create } from "zustand";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserType } from "@/shared/types";
import { USER_TYPES } from "@/shared/user-types";
import { Mascot } from "@/components/mascot/mascot";
import { Button } from "@/components/ui/button";
import { DEMOS } from "@/components/onboarding/demo";

interface TourState { active: boolean; step: number; start: () => void; next: () => void; prev: () => void; close: () => void }
export const useTour = create<TourState>((set) => ({
  active: false,
  step: 0,
  start: () => set({ active: true, step: 0 }),
  next: () => set((s) => ({ step: s.step + 1 })),
  prev: () => set((s) => ({ step: Math.max(0, s.step - 1) })),
  close: () => set({ active: false, step: 0 }),
}));

interface Step { target?: string; title: string; body: string; cta?: string; placement?: "top" | "bottom" | "left" | "right" | "center" }

function stepsFor(type: UserType): Step[] {
  const m = USER_TYPES[type];
  return [
    { title: `Hi, I'm ${m.mascot}.`, body: `I'm your ${m.label} teammate. Everything you ask me is answered with your team's playbook already in mind, even a plain "reply to this email". Let me show you around in 30 seconds.`, placement: "center", cta: "Show me" },
    { target: "composer", title: "Just talk to me", body: "Type here, paste text, or drop a PDF, Word file or image with the paperclip. Enter sends, Shift+Enter makes a new line. Press Stop any time.", placement: "top" },
    { target: "skills", title: "One-tap skills", body: `These are ${m.label} jobs I already know how to do. Tap one with text in the box and I run it immediately; tap it first and I'll ask you to paste.`, placement: "top" },
    { target: "history", title: "Your history, only yours", body: "Chats get a title automatically. Search, rename, pin or delete them. Nobody else, not even an admin, can open them.", placement: "right" },
    { target: "badges", title: "Which model, which lens", body: `Switch models per chat whenever you like; ${m.label}'s default is one tap away. The badge is the lens I apply to every reply.`, placement: "bottom" },
    { title: "Let's try one together", body: `I'll send a sample ${m.label} question for you and reply live. Watch it stream in.`, placement: "center", cta: "Run the demo" },
  ];
}

export function Tour({ type, onDemo, onFinish }: { type: UserType; onDemo: (prompt: string) => void; onFinish: () => void }) {
  const { active, step, next, prev, close } = useTour();
  const steps = stepsFor(type);
  const s = steps[step];
  const [rect, setRect] = useState<DOMRect | null>(null);
  const isMobile = typeof window !== "undefined" && window.innerWidth < 768;

  useLayoutEffect(() => {
    // Measure on the next frame so the spotlight never sets state during render commit.
    const target = active && s?.target ? document.querySelector<HTMLElement>(`[data-tour="${s.target}"]`) : null;
    const update = () => setRect(target ? target.getBoundingClientRect() : null);
    const raf = requestAnimationFrame(update);
    if (!target) return () => cancelAnimationFrame(raf);
    window.addEventListener("resize", update);
    const id = setInterval(update, 400);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", update); clearInterval(id); };
  }, [active, step, s?.target]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") finish(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  if (!active || !s) return null;

  function finish() { close(); onFinish(); }
  function advance() {
    if (step === steps.length - 1) {
      finish();
      onDemo(DEMOS[type][0].prompt);
      return;
    }
    next();
  }

  const pad = 10;
  const spot = rect && !isMobile ? { left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 } : null;

  // Card placement relative to the spotlight (positioning lives on a wrapper so
  // the entrance animation's transform never fights it).
  const cw = Math.min(360, (typeof window !== "undefined" ? window.innerWidth : 400) - 32);
  let wrap: React.CSSProperties = { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  if (spot) {
    const x = Math.min(Math.max(16, spot.left + spot.width / 2 - cw / 2), window.innerWidth - cw - 16);
    if (s.placement === "top") wrap = { left: x, bottom: window.innerHeight - spot.top + 16 };
    else if (s.placement === "bottom") wrap = { left: x, top: spot.top + spot.height + 16 };
    else if (s.placement === "right") wrap = { left: Math.min(spot.left + spot.width + 16, window.innerWidth - cw - 16), top: Math.max(16, Math.min(spot.top + 8, window.innerHeight - 280)) };
    else if (s.placement === "left") wrap = { left: Math.max(16, spot.left - cw - 16), top: spot.top };
  }

  return (
    <AnimatePresence>
      <motion.div key="tour" className="fixed inset-0 z-[80]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        {/* Spotlight: a hole punched with a huge box-shadow */}
        {spot ? (
          <motion.div
            className="absolute rounded-2xl ring-2 ring-type/70"
            animate={{ left: spot.left, top: spot.top, width: spot.width, height: spot.height }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            style={{ boxShadow: "0 0 0 9999px color-mix(in oklch, var(--background) 10%, oklch(0.1 0.02 265 / 0.62))" }}
          />
        ) : (
          <div className="absolute inset-0 bg-[oklch(0.1_0.02_265_/_0.62)] backdrop-blur-[2px]" onClick={finish} />
        )}

        <div className="absolute" style={{ ...wrap, width: spot ? cw : Math.min(420, cw + 60) }}>
        <motion.div
          key={step}
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="surface-float relative rounded-3xl p-5"
          role="dialog"
          aria-label="Guided tour"
        >
          <button onClick={finish} className="absolute right-3 top-3 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Skip tour"><X className="size-4" /></button>
          <div className={cn("flex gap-4", !spot && "flex-col items-center text-center")}>
            <Mascot type={type} size={spot ? 56 : 120} pose={step === steps.length - 1 ? "wave" : "idle"} className="shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-lg font-bold leading-tight">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2">
            <div className="flex gap-1">
              {steps.map((_, i) => <span key={i} className={cn("h-1.5 rounded-full transition-all", i === step ? "w-5 bg-type" : "w-1.5 bg-border")} />)}
            </div>
            <div className="ml-auto flex gap-1.5">
              {step > 0 && <Button variant="ghost" size="sm" className="rounded-full" onClick={prev}>Back</Button>}
              <Button size="sm" className="btn-type rounded-full px-4" onClick={advance}>
                {s.cta ?? "Next"} {step === steps.length - 1 ? <Sparkles data-icon="inline-end" /> : <ArrowRight data-icon="inline-end" />}
              </Button>
            </div>
          </div>
        </motion.div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
