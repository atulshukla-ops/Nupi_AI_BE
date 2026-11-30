"use client";
/**
 * Hero mascot for onboarding: the character inside a glowing circular portal.
 * The portal masks the artwork's edges with a soft feather, so the cut-outs
 * read as one clean object. Around it: a rotating dashed ring, orbiting light
 * dots, drifting sparkles and a slow breathing glow. Reduced motion stills it.
 */
import { useRef } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, AnimatePresence } from "motion/react";
import Image from "next/image";
import type { Skill, UserType } from "@/shared/types";
import { typeStyle } from "@/shared/user-types";

const SPARKS = [
  { x: "8%", y: "22%", s: 10, d: 0 }, { x: "88%", y: "18%", s: 7, d: 1.2 }, { x: "92%", y: "62%", s: 9, d: 2.1 },
  { x: "6%", y: "70%", s: 6, d: 0.6 }, { x: "70%", y: "6%", s: 6, d: 1.7 }, { x: "26%", y: "4%", s: 8, d: 2.6 },
];

export function HeroMascot({ type, pose = "wave", size = 300 }: { type: UserType; skills?: Skill[]; pose?: "wave" | "thinking" | "idle" | "still"; size?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5), py = useMotionValue(0.5);
  const sx = useSpring(px, { stiffness: 70, damping: 18 }), sy = useSpring(py, { stiffness: 70, damping: 18 });
  const rotateY = useTransform(sx, [0, 1], [-9, 9]);
  const rotateX = useTransform(sy, [0, 1], [6, -6]);
  const portal = size * 1.12;

  return (
    <div
      ref={ref}
      onPointerMove={(e) => { if (reduce || !ref.current) return; const r = ref.current.getBoundingClientRect(); px.set((e.clientX - r.left) / r.width); py.set((e.clientY - r.top) / r.height); }}
      onPointerLeave={() => { px.set(0.5); py.set(0.5); }}
      className="relative grid place-items-center"
      style={{ width: size * 1.5, height: size * 1.4, ...typeStyle(type) }}
    >
      {/* Outer breathing glow */}
      <motion.div aria-hidden className="absolute rounded-full" style={{ width: portal * 1.45, height: portal * 1.45, background: "radial-gradient(circle, color-mix(in oklch, var(--type) 28%, transparent), transparent 65%)", filter: "blur(24px)" }} animate={reduce ? undefined : { scale: [1, 1.07, 1], opacity: [0.8, 1, 0.8] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }} />
      {/* Rotating dashed ring */}
      <motion.div aria-hidden className="absolute rounded-full" style={{ width: portal * 1.22, height: portal * 1.22, border: "1.5px dashed color-mix(in oklch, var(--type) 45%, transparent)" }} animate={reduce ? undefined : { rotate: 360 }} transition={{ duration: 60, repeat: Infinity, ease: "linear" }} />
      {/* Orbiting light dots */}
      {!reduce && [0, 1, 2].map((i) => (
        <motion.div key={i} aria-hidden className="absolute" style={{ width: portal * 1.22, height: portal * 1.22 }} animate={{ rotate: 360 }} transition={{ duration: 18 + i * 7, repeat: Infinity, ease: "linear", delay: -i * 5 }}>
          <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-type" style={{ width: 10 - i * 2, height: 10 - i * 2, boxShadow: "0 0 14px 3px color-mix(in oklch, var(--type) 70%, transparent)" }} />
        </motion.div>
      ))}
      {/* Portal disc */}
      <div aria-hidden className="absolute rounded-full" style={{ width: portal, height: portal, background: "radial-gradient(circle at 50% 35%, color-mix(in oklch, var(--type) 35%, var(--card)) 0%, color-mix(in oklch, var(--type) 14%, var(--card)) 55%, color-mix(in oklch, var(--type) 6%, var(--background)) 100%)", boxShadow: "inset 0 2px 0 oklch(1 0 0 / 0.18), inset 0 -30px 60px -30px color-mix(in oklch, var(--type) 50%, transparent), 0 30px 80px -30px color-mix(in oklch, var(--type) 60%, black)" }} />
      <div aria-hidden className="absolute rounded-full border border-white/10" style={{ width: portal, height: portal }} />
      {/* Sparkles */}
      {!reduce && SPARKS.map((p, i) => (
        <motion.span key={i} aria-hidden className="absolute text-type" style={{ left: p.x, top: p.y, width: p.s, height: p.s }} animate={{ opacity: [0, 1, 0], scale: [0.4, 1, 0.4], y: [0, -8, 0] }} transition={{ duration: 3.2, repeat: Infinity, delay: p.d, ease: "easeInOut" }}>
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2c.7 5.2 3.3 7.8 8.5 8.5-5.2.7-7.8 3.3-8.5 8.5-.7-5.2-3.3-7.8-8.5-8.5C8.7 9.8 11.3 7.2 12 2z" /></svg>
        </motion.span>
      ))}
      {/* Mascot, feathered into the portal */}
      <motion.div style={{ rotateX, rotateY, transformPerspective: 1000 }} className="relative z-10">
        <AnimatePresence mode="wait">
          <motion.div key={type} initial={{ y: 40, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: -16, opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 220, damping: 18 }}>
            <motion.div animate={reduce || pose === "still" ? undefined : pose === "thinking" ? { rotate: [-2, 2, -2], y: [0, -4, 0] } : { y: [0, -10, 0] }} transition={{ duration: pose === "thinking" ? 1.4 : 4.5, repeat: Infinity, ease: "easeInOut" }} className="relative" style={{ width: size, height: size }}>
              <div className="absolute inset-0" style={{ WebkitMaskImage: "radial-gradient(ellipse 58% 62% at 50% 52%, black 55%, transparent 100%)", maskImage: "radial-gradient(ellipse 58% 62% at 50% 52%, black 55%, transparent 100%)" }}>
                <Image src={`/mascots/${type}.png`} alt="" fill sizes={`${size}px`} priority draggable={false} className="object-contain" />
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>
        {pose === "thinking" && (
          <div className="absolute right-[12%] top-[10%] flex items-end gap-1" aria-hidden>
            {[0, 1, 2].map((i) => <motion.span key={i} className="block rounded-full bg-type/80" style={{ width: 6 + i * 2, height: 6 + i * 2 }} animate={{ y: [0, -5, 0], opacity: [0.4, 1, 0.4] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.18 }} />)}
          </div>
        )}
      </motion.div>
    </div>
  );
}
