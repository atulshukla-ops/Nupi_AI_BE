import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Soft-3D icon from public/icons3d (Microsoft Fluent 3D emoji, MIT licensed).
 * Pass the file stem, e.g. "rocket". Unknown names fall back to "sparkles".
 */
export const ICON3D = ["rocket","scales","memo","question","target","gavel","chart","magnifier","books","pen","compare","checklist","shield","megaphone","share","people","sparkles","book","mail","reply","handshake","briefcase","speech","heart","star","calendar","bug","shuffle","repeat","laptop","plug","package","calculator","receipt","pie","bell","wallet","lock","bolt","gauge","toggle","bar","key","brain","trophy","robot","folder","paperclip","light","crown","gear","ticket","hourglass"] as const;
export type Icon3DName = (typeof ICON3D)[number];

export function Icon3D({ name, size = 28, className, glow = false }: { name?: string; size?: number; className?: string; glow?: boolean }) {
  const n = (ICON3D as readonly string[]).includes(name ?? "") ? name! : "sparkles";
  return (
    <span className={cn("relative inline-block shrink-0 select-none", className)} style={{ width: size, height: size }} aria-hidden>
      <Image src={`/icons3d/${n}.png`} alt="" fill sizes={`${size}px`} draggable={false} className={cn("object-contain", glow && "drop-shadow-[0_6px_10px_color-mix(in_oklch,var(--type)_35%,transparent)]")} />
    </span>
  );
}
