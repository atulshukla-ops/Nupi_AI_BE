"use client";
import { useStore } from "@/lib/store";

/** True once the persisted mock store has loaded from localStorage. */
export function useHydrated() {
  return useStore((s) => s.hydrated);
}
