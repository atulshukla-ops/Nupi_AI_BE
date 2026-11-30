"use client";
/**
 * One-time splash intro (per browser session): the logo breathes in, the seven
 * mascots pop up in a row, then the whole thing lifts away to reveal the page.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Logo } from "@/components/shared/logo";
import { Mascot } from "@/components/mascot/mascot";
import { USER_TYPE_ORDER } from "@/shared/user-types";

const KEY = "nupi-splash-seen";

export function Splash() {
  const reduce = useReducedMotion();
  const [show, setShow] = useState(false);
  // Decide once per mount (React strict mode re-runs effects; the ref survives that).
  const decided = useRef<boolean | null>(null);

  useEffect(() => {
    if (decided.current === null) {
      try {
        decided.current = !sessionStorage.getItem(KEY);
        sessionStorage.setItem(KEY, "1");
      } catch { decided.current = true; }
    }
    if (!decided.current) return;
    const on = setTimeout(() => setShow(true), 0);
    const off = setTimeout(() => setShow(false), reduce ? 600 : 2100);
    return () => { clearTimeout(on); clearTimeout(off); };
  }, [reduce]);

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="splash"
          className="fixed inset-0 z-[100] grid place-items-center bg-background"
          exit={{ y: "-100%", transition: { duration: 0.7, ease: [0.76, 0, 0.24, 1] } }}
          aria-hidden
        >
          <div className="mesh absolute inset-0 opacity-80" />
          <div className="relative flex flex-col items-center gap-10">
            <motion.div initial={{ scale: 0.6, opacity: 0, filter: "blur(8px)" }} animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
              <Logo size={56} className="text-4xl" />
            </motion.div>
            <div className="flex items-end gap-2 sm:gap-4">
              {USER_TYPE_ORDER.map((t, i) => (
                <motion.div
                  key={t}
                  initial={{ y: 40, opacity: 0, scale: 0.6 }}
                  animate={{ y: 0, opacity: 1, scale: 1 }}
                  transition={{ delay: 0.35 + i * 0.08, type: "spring", stiffness: 320, damping: 16 }}
                >
                  <Mascot type={t} size={i === 3 ? 84 : 64} pose="still" halo={false} />
                </motion.div>
              ))}
            </div>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className="text-sm text-muted-foreground">
              An AI teammate who knows your job.
            </motion.p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
