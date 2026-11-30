"use client";
/**
 * Hero "stage": seven mascots on floating glass platforms, arranged in a soft
 * arc. One mascot is featured at a time (auto-cycles, pauses on hover) with its
 * name and tagline in a speech card. Gentle pointer parallax on fine pointers.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { cn } from "@/lib/utils";
import type { UserType } from "@/shared/types";
import { USER_TYPES, USER_TYPE_ORDER, typeStyle } from "@/shared/user-types";
import { Mascot } from "@/components/mascot/mascot";

const SLOTS: Record<UserType, { x: number; y: number; depth: number; size: number }> = {
  founder: { x: 50, y: 40, depth: 1, size: 150 },
  legal: { x: 22, y: 30, depth: 0.7, size: 112 },
  marketing: { x: 78, y: 30, depth: 0.7, size: 112 },
  sales: { x: 12, y: 70, depth: 0.5, size: 100 },
  hr: { x: 88, y: 70, depth: 0.5, size: 100 },
  qa: { x: 32, y: 80, depth: 0.85, size: 108 },
  finance: { x: 68, y: 80, depth: 0.85, size: 108 },
};

export function HeroStage({ className, featured: controlled, onFeature }: { className?: string; featured?: UserType | null; onFeature?: (t: UserType) => void }) {
  const reduce = useReducedMotion();
  const [auto, setAuto] = useState<UserType>("founder");
  const [paused, setPaused] = useState(false);
  const featured = controlled ?? auto;
  const ref = useRef<HTMLDivElement>(null);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 20 });
  const sy = useSpring(my, { stiffness: 60, damping: 20 });

  useEffect(() => {
    if (paused || controlled) return;
    const id = setInterval(() => {
      setAuto((cur) => USER_TYPE_ORDER[(USER_TYPE_ORDER.indexOf(cur) + 1) % USER_TYPE_ORDER.length]);
    }, 3200);
    return () => clearInterval(id);
  }, [paused, controlled]);

  function onMove(e: React.MouseEvent) {
    if (reduce || !ref.current || !window.matchMedia("(pointer: fine)").matches) return;
    const r = ref.current.getBoundingClientRect();
    mx.set((e.clientX - r.left) / r.width - 0.5);
    my.set((e.clientY - r.top) / r.height - 0.5);
  }

  const meta = USER_TYPES[featured];

  return (
    <div
      ref={ref}
      onMouseMove={onMove}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => { setPaused(false); mx.set(0); my.set(0); }}
      className={cn("relative h-full w-full", className)}
      style={typeStyle(featured)}
    >
      {/* Ambient glow follows the featured team */}
      <motion.div
        aria-hidden
        className="absolute inset-0 rounded-[40px]"
        animate={{ background: `radial-gradient(60% 55% at 50% 45%, color-mix(in oklch, var(--type) 26%, transparent), transparent 70%)` }}
        transition={{ duration: 0.8 }}
      />
      {USER_TYPE_ORDER.map((t) => (
        <StageSlot key={t} type={t} featured={featured === t} dim={featured !== t} sx={sx} sy={sy} onClick={() => { setAuto(t); onFeature?.(t); }} />
      ))}

      {/* Speech card */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={featured}
            initial={{ y: 14, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: -8, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="glass flex items-center gap-3 rounded-2xl px-4 py-3"
          >
            <span className="size-2.5 rounded-full bg-type shadow-[0_0_0_4px_color-mix(in_oklch,var(--type)_22%,transparent)]" />
            <div className="leading-tight">
              <div className="font-display text-sm font-bold">
                {meta.mascot} <span className="font-medium text-muted-foreground">· {meta.label}</span>
              </div>
              <div className="text-xs text-muted-foreground">{meta.tagline}</div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function StageSlot({ type, featured, dim, sx, sy, onClick }: { type: UserType; featured: boolean; dim: boolean; sx: ReturnType<typeof useSpring>; sy: ReturnType<typeof useSpring>; onClick: () => void }) {
  const s = SLOTS[type];
  const x = useTransform(sx, (v) => v * 28 * s.depth);
  const y = useTransform(sy, (v) => v * 20 * s.depth);
  const size = featured ? s.size * 1.18 : s.size;
  return (
    <motion.button
      type="button"
      onClick={onClick}
      style={{ left: `${s.x}%`, top: `${s.y}%`, x, y, zIndex: featured ? 30 : Math.round(s.depth * 10), ...typeStyle(type) }}
      className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full outline-none focus-visible:ring-4 focus-visible:ring-type/30"
      aria-label={`${USER_TYPES[type].mascot}, ${USER_TYPES[type].label}`}
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.97 }}
    >
      <motion.div animate={{ scale: featured ? 1 : 0.92, opacity: dim ? 0.78 : 1, filter: dim ? "saturate(0.85)" : "saturate(1)" }} transition={{ duration: 0.5 }} className="relative flex flex-col items-center">
        {/* Platform */}
        <div
          aria-hidden
          className="absolute left-1/2 top-[72%] -translate-x-1/2 rounded-[50%]"
          style={{
            width: size * 1.1,
            height: size * 0.34,
            background: "linear-gradient(180deg, color-mix(in oklch, var(--card) 85%, var(--type)), color-mix(in oklch, var(--card) 55%, var(--type)))",
            boxShadow: "inset 0 2px 0 oklch(1 0 0 / 0.7), 0 30px 40px -22px color-mix(in oklch, var(--type) 70%, black)",
            opacity: featured ? 1 : 0.85,
          }}
        />
        <Mascot type={type} size={size} pose={featured ? "wave" : "idle"} halo={featured} />
      </motion.div>
    </motion.button>
  );
}
