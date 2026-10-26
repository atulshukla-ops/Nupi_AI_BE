"use client";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { Check, Info, TriangleAlert, X as XIcon, Loader2 } from "lucide-react";

/** Toasts: frosted card with a coloured accent rail and a gradient icon orb. */
const Toaster = ({ ...props }: ToasterProps) => {
  const { resolvedTheme = "dark" } = useTheme();
  const orb = (cls: string, icon: React.ReactNode) => <span className={`nupi-toast-orb ${cls}`}>{icon}</span>;
  return (
    <Sonner
      theme={resolvedTheme as ToasterProps["theme"]}
      className="toaster group"
      offset={20}
      gap={10}
      duration={3800}
      icons={{
        success: orb("is-success", <Check className="size-4" strokeWidth={3} />),
        info: orb("is-info", <Info className="size-4" />),
        warning: orb("is-warning", <TriangleAlert className="size-4" />),
        error: orb("is-error", <XIcon className="size-4" strokeWidth={3} />),
        loading: orb("is-info", <Loader2 className="size-4 animate-spin" />),
      }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "nupi-toast",
          title: "nupi-toast-title",
          description: "nupi-toast-desc",
          closeButton: "nupi-toast-close",
          actionButton: "btn-brand rounded-full px-3 py-1 text-xs font-semibold",
          cancelButton: "btn-soft rounded-full px-3 py-1 text-xs font-semibold",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
