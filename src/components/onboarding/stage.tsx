"use client";
/**
 * Playable onboarding stage: the selected mascot steps forward and offers three
 * demo chips. Tapping one plays a short scripted exchange (typed prompt, then a
 * streamed reply) so the person feels what the tool does before signing in.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Play, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserType } from "@/shared/types";
import { USER_TYPES, typeStyle } from "@/shared/user-types";
import { Mascot } from "@/components/mascot/mascot";
import { Markdown } from "@/components/chat/markdown";
import { DEMOS } from "./demo";

export function OnboardingStage({ type, compact = false }: { type: UserType; compact?: boolean }) {
  const meta = USER_TYPES[type];
  const reduce = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const [typed, setTyped] = useState("");
  const [reply, setReply] = useState("");
  const [phase, setPhase] = useState<"idle" | "typing" | "thinking" | "replying" | "done">("idle");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  // The parent remounts this component per team (key={type}); just clear timers on unmount.
  function clear() { timers.current.forEach(clearTimeout); timers.current = []; }
  useEffect(() => clear, []);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  function play(i: number) {
    clear();
    const d = DEMOS[type][i];
    setActive(i); setTyped(""); setReply(""); setPhase("typing");
    if (reduce) { setTyped(d.prompt); setReply(d.reply); setPhase("done"); return; }
    // Type the prompt
    d.prompt.split("").forEach((_, k) => later(() => setTyped(d.prompt.slice(0, k + 1)), 18 * k));
    const tEnd = 18 * d.prompt.length + 250;
    later(() => setPhase("thinking"), tEnd);
    // Stream the reply
    const tokens = d.reply.match(/\S+\s*/g) ?? [d.reply];
    later(() => setPhase("replying"), tEnd + 700);
    tokens.forEach((_, k) => later(() => setReply(tokens.slice(0, k + 1).join("")), tEnd + 700 + 45 * k));
    later(() => setPhase("done"), tEnd + 700 + 45 * tokens.length + 50);
  }

  return (
    <div className="relative flex h-full flex-col" style={typeStyle(type)}>
      {/* Character */}
      <div className={cn("relative flex items-end justify-center", compact ? "h-44" : "h-64 lg:h-80")}>
        <div aria-hidden className="absolute bottom-6 h-10 w-56 rounded-[50%] bg-type/25 blur-2xl" />
        <AnimatePresence mode="wait">
          <motion.div key={type} initial={{ y: 30, opacity: 0, scale: 0.85 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -10, opacity: 0, scale: 0.95 }} transition={{ type: "spring", stiffness: 240, damping: 18 }}>
            <Mascot type={type} size={compact ? 150 : 230} pose={phase === "thinking" ? "thinking" : phase === "idle" ? "wave" : "idle"} priority />
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="text-center">
        <AnimatePresence mode="wait">
          <motion.div key={type} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}>
            <h2 className="text-3xl font-extrabold tracking-tight">
              Hi, I&apos;m <span className="text-gradient-type">{meta.mascot}</span>.
            </h2>
            <p className="mt-1 text-muted-foreground">{meta.tagline} I&apos;m your {meta.label} teammate.</p>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Demo chips */}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {DEMOS[type].map((d, i) => (
          <button
            key={d.chip}
            type="button"
            onClick={() => play(i)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition",
              active === i ? "btn-type" : "btn-soft text-foreground/90",
            )}
          >
            {active === i ? <Sparkles className="size-3.5" /> : <Play className="size-3.5 text-type" />} {d.chip}
          </button>
        ))}
      </div>

      {/* Mini conversation */}
      <div className="mt-4 min-h-[150px]">
        <AnimatePresence>
          {active !== null && (
            <motion.div key={`${type}-${active}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-auto w-full max-w-md space-y-3">
              <div className="flex justify-end">
                <div className="surface max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 text-sm">
                  {typed}
                  {phase === "typing" && <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-foreground/70" />}
                </div>
              </div>
              {(phase === "thinking" || phase === "replying" || phase === "done") && (
                <div className="flex items-start gap-2.5">
                  <Mascot type={type} size={30} pose="still" halo={false} className="mt-0.5 shrink-0" />
                  <div className="surface rounded-2xl rounded-tl-md px-3.5 py-2.5 text-sm">
                    {phase === "thinking" ? (
                      <div className="flex h-5 items-center gap-1">
                        {[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-type/70" style={{ animationDelay: `${i * 0.15}s` }} />)}
                      </div>
                    ) : (
                      <div className={cn(phase === "replying" && "cursor-blink")}>
                        <Markdown content={reply} className="text-sm [&_table]:text-xs" />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {active === null && (
          <p className="text-center text-xs text-muted-foreground">Tap a chip to see {meta.mascot} in action.</p>
        )}
      </div>
    </div>
  );
}
