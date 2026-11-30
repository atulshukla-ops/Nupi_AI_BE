"use client";
/**
 * Hero "product window": a frosted app frame that cycles through the teams,
 * typing a prompt and streaming a short reply with that team's mascot.
 */
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Paperclip, Slash, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { UserType } from "@/shared/types";
import { USER_TYPES, USER_TYPE_ORDER, typeStyle } from "@/shared/user-types";
import { Mascot } from "@/components/mascot/mascot";
import { Markdown } from "@/components/chat/markdown";
import { DEMOS } from "@/components/onboarding/demo";
import { TypeBadge } from "@/components/shared/type-badge";

export function ProductWindow({ className, onTeam }: { className?: string; onTeam?: (t: UserType) => void }) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [typed, setTyped] = useState("");
  const [reply, setReply] = useState("");
  const [phase, setPhase] = useState<"typing" | "thinking" | "replying" | "done">("typing");
  const type = USER_TYPE_ORDER[i % USER_TYPE_ORDER.length];
  const demo = DEMOS[type][0];

  useEffect(() => {
    onTeam?.(type);
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
    later(() => { setTyped(""); setReply(""); setPhase("typing"); }, 0);
    if (reduce) { later(() => { setTyped(demo.prompt); setReply(demo.reply); setPhase("done"); }, 0); later(() => setI((v) => v + 1), 4000); return () => timers.forEach(clearTimeout); }
    demo.prompt.split("").forEach((_, k) => later(() => setTyped(demo.prompt.slice(0, k + 1)), 28 * k));
    const t1 = 28 * demo.prompt.length + 300;
    later(() => setPhase("thinking"), t1);
    const tokens = demo.reply.match(/\S+\s*/g) ?? [demo.reply];
    later(() => setPhase("replying"), t1 + 800);
    tokens.forEach((_, k) => later(() => setReply(tokens.slice(0, k + 1).join("")), t1 + 800 + 50 * k));
    const tEnd = t1 + 800 + 50 * tokens.length;
    later(() => setPhase("done"), tEnd);
    later(() => setI((v) => v + 1), tEnd + 2600);
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, reduce]);

  const meta = USER_TYPES[type];

  return (
    <div className={cn("relative", className)} style={typeStyle(type)}>
      <motion.div layout className="surface-float relative overflow-hidden rounded-[28px]">
        {/* Title bar */}
        <div className="flex items-center gap-2 border-b border-border/70 bg-card/60 px-4 py-2.5">
          <span className="flex gap-1.5"><i className="size-2.5 rounded-full bg-[#ff5f57]" /><i className="size-2.5 rounded-full bg-[#febc2e]" /><i className="size-2.5 rounded-full bg-[#28c840]" /></span>
          <span className="ml-2 text-xs font-medium text-muted-foreground">NUPI AI · {meta.label}</span>
          <span className="ml-auto"><TypeBadge type={type} /></span>
        </div>
        <div className="relative min-h-[300px] space-y-4 p-4 sm:p-5">
          <div className="mesh-type pointer-events-none absolute inset-0 opacity-60" />
          {/* user bubble */}
          <div className="relative flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-type-tint px-3.5 py-2 text-sm ring-1 ring-type/15">
              {typed}{phase === "typing" && <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-foreground/70" />}
            </div>
          </div>
          {/* assistant */}
          <AnimatePresence>
            {phase !== "typing" && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="relative flex items-start gap-3">
                <Mascot type={type} size={40} pose={phase === "thinking" ? "thinking" : "still"} halo={false} className="shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="mb-1 text-xs font-semibold">{meta.mascot}</div>
                  {phase === "thinking" ? (
                    <div className="flex h-5 items-center gap-1">{[0, 1, 2].map((k) => <span key={k} className="size-1.5 animate-bounce rounded-full bg-type/70" style={{ animationDelay: `${k * 0.15}s` }} />)}</div>
                  ) : (
                    <div className={cn(phase === "replying" && "cursor-blink")}><Markdown content={reply} className="text-sm [&_table]:text-xs" /></div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        {/* composer strip */}
        <div className="m-3 flex items-center gap-2 rounded-2xl border bg-card px-3 py-2 text-sm text-muted-foreground shadow-xs">
          <Paperclip className="size-4" /><Slash className="size-4" />
          <span className="flex-1">Message {meta.mascot}, or type / for commands</span>
          <span className="btn-type grid size-7 place-items-center rounded-full"><ArrowUp className="size-4" /></span>
        </div>
      </motion.div>
      {/* team progress dots */}
      <div className="mt-3 flex justify-center gap-1.5">
        {USER_TYPE_ORDER.map((t, k) => (
          <button key={t} onClick={() => setI(k)} aria-label={USER_TYPES[t].label} style={typeStyle(t)} className={cn("h-1.5 rounded-full transition-all", t === type ? "w-6 bg-type" : "w-1.5 bg-border hover:bg-type/50")} />
        ))}
      </div>
    </div>
  );
}
