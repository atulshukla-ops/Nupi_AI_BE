"use client";
/**
 * Mascot: renders the team's character artwork (public/mascots/*.png) on a soft
 * accent halo, with pose-specific motion:
 *   idle      gentle float
 *   wave      quick bob (used when greeting / selected)
 *   thinking  tilt + thought dots (used while a reply streams)
 *   sleeping  desaturated + "zz" (out of credit)
 *   ticket    holding an "ADMIT ONE" ticket (waiting for approval)
 */
import Image from "next/image";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import type { UserType } from "@/shared/types";
import { USER_TYPES, typeStyle } from "@/shared/user-types";

export type MascotPose = "idle" | "wave" | "thinking" | "sleeping" | "ticket" | "still";

interface Props {
  type: UserType;
  pose?: MascotPose;
  size?: number;
  className?: string;
  /** Soft radial halo behind the character. */
  halo?: boolean;
  /** Animate in with a spring when mounted. */
  enter?: boolean;
  priority?: boolean;
}

export function Mascot({ type, pose = "idle", size = 120, className, halo = true, enter = false, priority }: Props) {
  const meta = USER_TYPES[type];
  const reduce = useReducedMotion();
  const anim = reduce || pose === "still" ? "" : pose === "thinking" ? "animate-think" : pose === "wave" ? "animate-bob" : pose === "sleeping" ? "" : "animate-float";

  return (
    <motion.div
      initial={enter ? { scale: 0.7, opacity: 0, y: 16 } : false}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 18 }}
      className={cn("relative inline-grid place-items-center select-none", className)}
      style={{ width: size, height: size, ...typeStyle(type) }}
      role="img"
      aria-label={`${meta.mascot}, ${meta.mascotDescription}`}
    >
      {halo && (
        <div
          aria-hidden
          className="absolute inset-[6%] rounded-full"
          style={{
            background: "radial-gradient(circle at 50% 45%, color-mix(in oklch, var(--type) 30%, transparent), color-mix(in oklch, var(--type) 10%, transparent) 55%, transparent 72%)",
            filter: "blur(2px)",
          }}
        />
      )}
      <div
        className={cn("relative h-full w-full", anim, pose === "sleeping" && "opacity-80 saturate-[0.6] rotate-6")}
        style={size >= 200 ? { WebkitMaskImage: "radial-gradient(ellipse 60% 64% at 50% 52%, black 60%, transparent 100%)", maskImage: "radial-gradient(ellipse 60% 64% at 50% 52%, black 60%, transparent 100%)" } : undefined}
      >
        <Image
          src={`/mascots/${type}.png`}
          alt=""
          fill
          sizes={`${size}px`}
          priority={priority}
          draggable={false}
          className="object-contain drop-shadow-[0_14px_18px_color-mix(in_oklch,var(--type)_35%,transparent)]"
        />
      </div>

      {pose === "thinking" && (
        <div className="absolute -right-1 top-[6%] flex items-end gap-0.5" aria-hidden>
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="block rounded-full bg-type/70"
              style={{ width: 5 + i * 2, height: 5 + i * 2 }}
              animate={reduce ? undefined : { y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.18 }}
            />
          ))}
        </div>
      )}
      {pose === "sleeping" && (
        <div className="absolute right-[4%] top-[2%] font-display text-type" aria-hidden>
          {[0, 1].map((i) => (
            <span key={i} className="absolute font-bold" style={{ fontSize: size * 0.14, animation: reduce ? undefined : `nupi-zz 2.6s ${i * 0.9}s ease-out infinite` }}>
              z
            </span>
          ))}
        </div>
      )}
      {pose === "ticket" && (
        <motion.div
          aria-hidden
          initial={{ rotate: -14, y: 6, opacity: 0 }}
          animate={{ rotate: [-10, -6, -10], y: [0, -3, 0], opacity: 1 }}
          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -right-[6%] bottom-[10%] rounded-lg border border-amber-300 bg-gradient-to-b from-amber-100 to-amber-200 px-2 py-1 text-amber-900 shadow-md"
          style={{ fontSize: Math.max(9, size * 0.085) }}
        >
          <div className="font-display font-extrabold leading-none tracking-wide">ADMIT ONE</div>
          <div className="mt-0.5 border-t border-dashed border-amber-400 pt-0.5 text-[0.8em] opacity-80">NUPI AI</div>
        </motion.div>
      )}
    </motion.div>
  );
}
