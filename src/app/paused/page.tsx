"use client";
/** Out-of-credit hard stop: friendly mascot-sleeping screen. */
import Link from "next/link";
import { Guard } from "@/components/shared/guard";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Mascot } from "@/components/mascot/mascot";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/shared/theme-toggle";

import { USER_TYPES, typeStyle } from "@/shared/user-types";

function nextMonthFirst() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 1, 1).toLocaleDateString(undefined, { day: "numeric", month: "long" });
}

export default function PausedPage() {
  return (
    <Guard require="approved">
      <Inner />
    </Guard>
  );
}

function Inner() {
  const user = useCurrentUser()!;
  const meta = USER_TYPES[user.type];
  return (
    <div className="flex min-h-dvh flex-col bg-background" style={typeStyle(user.type)}>
      <header className="flex items-center justify-between px-5 py-4 sm:px-8"><Link href="/"><Logo size={32} className="text-lg" /></Link><ThemeToggle className="rounded-full" /></header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="surface-raised w-full max-w-md rounded-3xl border p-8 text-center">
          <div className="relative mx-auto mb-6 grid h-40 place-items-center">
            <div className="absolute inset-x-8 bottom-2 h-20 rounded-[50%] bg-type-soft blur-xl" />
            <Mascot type={user.type} pose="sleeping" size={128} />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Out of credits until the {nextMonthFirst().split(" ")[0]}<sup>{ordinal(Number(nextMonthFirst().split(" ")[0]))}</sup></h1>
          <p className="mt-2 text-muted-foreground">
            {meta.mascot} is napping. This month&apos;s shared API credit has been used up, so NUPI AI is paused until it renews on {nextMonthFirst()}.
          </p>
          <p className="mt-4 text-xs text-muted-foreground">Your chats are safe and will be right here when we are back.</p>
          <Button asChild variant="ghost" className="btn-soft mt-5 rounded-full">
            <Link href="/chat">Browse my chats</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
}
