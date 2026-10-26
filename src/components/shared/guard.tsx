"use client";
/**
 * Client-side route guard for the prototype.
 * In the real app this logic lives in Next middleware + Supabase session checks.
 *
 *   require="approved" → must be logged in, approved and switched on
 *   require="admin"    → as above plus the Admin flag
 *   require="pending"  → must be logged in with a pending request
 */
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useHydrated } from "@/hooks/use-hydrated";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Skeleton } from "@/components/ui/skeleton";

export function Guard({ require, children }: { require: "approved" | "admin" | "pending"; children: React.ReactNode }) {
  const hydrated = useHydrated();
  const user = useCurrentUser();
  const router = useRouter();

  const ok =
    !!user &&
    (require === "pending"
      ? user.status === "pending"
      : user.status === "approved" && user.active && (require !== "admin" || user.isAdmin || user.isSubAdmin));

  useEffect(() => {
    if (!hydrated) return;
    if (!user) router.replace("/signup");
    else if (!ok) {
      if (user.status === "pending") router.replace("/waiting");
      else if (user.status === "rejected") router.replace("/signup?rejected=1");
      else if (!user.active) router.replace("/signup?off=1");
      else router.replace("/chat");
    }
  }, [hydrated, user, ok, router]);

  if (!hydrated || !ok) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-8">
        <div className="w-full max-w-md space-y-3">
          <Skeleton className="h-8 w-1/2" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
