"use client";
/**
 * Client-side providers: theme (follows the device by default), toasts,
 * tooltips and the prototype control panel.
 */
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { ProtoPanel } from "@/components/proto/proto-panel";
import { useEffect } from "react";
import { useStore } from "@/lib/store";

/** Loads the signed-in user and their data from the server once per page load. */
function SessionBoot() {
  const load = useStore((s) => s.loadSession);
  useEffect(() => { void load(); }, [load]);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} disableTransitionOnChange>
      <TooltipProvider delayDuration={300}>
        <SessionBoot />
        {children}
        <Toaster position="bottom-right" closeButton />
        <ProtoPanel />
      </TooltipProvider>
    </ThemeProvider>
  );
}
