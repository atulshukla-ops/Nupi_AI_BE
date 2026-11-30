import { cn } from "@/lib/utils";
import type { User } from "@/shared/types";
import { typeStyle } from "@/shared/user-types";

/** Initials avatar tinted with the person's team colour. Used wherever another person is shown. */
export function UserAvatar({ user, size = 40, className }: { user: Pick<User, "fullName" | "type">; size?: number; className?: string }) {
  const initials = user.fullName.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.36, ...typeStyle(user.type), background: "linear-gradient(180deg, color-mix(in oklch, var(--type) 70%, white), var(--type) 60%, color-mix(in oklch, var(--type) 85%, black))", boxShadow: "inset 0 1px 0 oklch(1 0 0 / 0.5), 0 6px 14px -8px color-mix(in oklch, var(--type) 70%, black)" }}
      className={cn("grid shrink-0 place-items-center rounded-full font-display font-bold text-white", className)}
      aria-hidden
    >
      {initials}
    </span>
  );
}
