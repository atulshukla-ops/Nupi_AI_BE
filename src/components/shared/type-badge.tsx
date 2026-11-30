import { cn } from "@/lib/utils";
import type { UserType } from "@/shared/types";
import { USER_TYPES, typeStyle } from "@/shared/user-types";

/** Pill showing the user type in its accent colour. */
export function TypeBadge({ type, className, size = "sm" }: { type: UserType; className?: string; size?: "sm" | "md" }) {
  return (
    <span
      style={typeStyle(type)}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-type/20 bg-type-soft font-medium text-type",
        size === "sm" ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-sm",
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-type shadow-[0_0_0_3px_color-mix(in_oklch,var(--type)_25%,transparent)]" />
      {USER_TYPES[type].label}
    </span>
  );
}
