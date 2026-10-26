"use client";
import { selectCurrentUser, useStore } from "@/lib/store";

export function useCurrentUser() {
  return useStore(selectCurrentUser);
}
