import Image from "next/image";
import { cn } from "@/lib/utils";

/** NUPI AI lockup: the official NUPI mark (navy tile, coral dot) plus an "AI" wordmark. */
export function Logo({ className, size = 30, withText = true }: { className?: string; size?: number; withText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-display font-bold tracking-tight", className)}>
      <span className="relative inline-block shrink-0 overflow-hidden rounded-[26%] shadow-[0_6px_14px_-6px_oklch(0.27_0.05_220_/_0.6),inset_0_1px_0_oklch(1_0_0_/_0.15)]" style={{ width: size, height: size }}>
        <Image src="/brand/nupi-mark.png" alt="NUPI" fill sizes={`${size}px`} className="object-cover" priority />
      </span>
      {withText && (
        <span className="leading-none">
          NUPI<span className="ml-1 text-gradient-brand">AI</span>
        </span>
      )}
    </span>
  );
}
