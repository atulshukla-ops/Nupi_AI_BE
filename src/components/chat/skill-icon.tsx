"use client";
/** A skill's icon: a 3D icon by stored name (see shared/icon3d.tsx). */
import { Icon3D } from "@/components/shared/icon3d";

export function SkillIcon({ name, className, size = 20 }: { name?: string; className?: string; size?: number }) {
  return <Icon3D name={name} size={size} className={className} />;
}
