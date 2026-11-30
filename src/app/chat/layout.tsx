"use client";
/**
 * App shell for approved users: left sidebar (drawer on mobile), credit
 * banner, and the page content. Sets the --type accent for the whole shell.
 */
import { useState } from "react";
import { Guard } from "@/components/shared/guard";
import { useCurrentUser } from "@/hooks/use-current-user";
import { typeStyle } from "@/shared/user-types";
import { Sidebar } from "@/components/chat/sidebar";
import { CreditBanner } from "@/components/chat/credit-banner";
import { ChatShellContext } from "@/components/chat/chat-shell-context";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <Guard require="approved">
      <Shell>{children}</Shell>
    </Guard>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const user = useCurrentUser()!;
  const [open, setOpen] = useState(false);
  return (
    <ChatShellContext.Provider value={{ openSidebar: () => setOpen(true) }}>
      <div className="relative flex h-dvh w-full gap-3 overflow-hidden bg-background p-0 md:p-3" style={typeStyle(user.type)}>
        <div aria-hidden className="mesh pointer-events-none absolute inset-0 opacity-40" />
        <div className="relative hidden w-[276px] shrink-0 overflow-hidden rounded-3xl border border-border/60 bg-sidebar shadow-md md:block">
          <Sidebar />
        </div>
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent side="left" className="w-[300px] p-0" showCloseButton={false}>
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <Sidebar onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
        <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-card/40 md:rounded-3xl md:border md:border-border/60 md:shadow-md">
          <CreditBanner />
          {children}
        </div>
      </div>
    </ChatShellContext.Provider>
  );
}
