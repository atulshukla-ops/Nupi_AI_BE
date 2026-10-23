"use client";
/** Soft filled text field with label and optional hint/error, matching the design system. */
import { forwardRef, useId } from "react";
import { cn } from "@/lib/utils";

type Base = {
  label?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  leading?: React.ReactNode;
};

export const TextField = forwardRef<HTMLInputElement, Base & React.InputHTMLAttributes<HTMLInputElement>>(function TextField(
  { label, hint, error, required, className, leading, id, ...props }, ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={fid} className="text-[13px] font-medium text-foreground/90">
          {label} {required && <span className="text-type">*</span>}
        </label>
      )}
      <div className={cn("field flex items-center gap-2 px-3.5", error && "border-destructive/60")}>
        {leading && <span className="text-muted-foreground">{leading}</span>}
        <input ref={ref} id={fid} aria-invalid={!!error} className="h-11 w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground/70" {...props} />
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
});

export const TextArea = forwardRef<HTMLTextAreaElement, Base & React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function TextArea(
  { label, hint, error, required, className, id, ...props }, ref,
) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={fid} className="text-[13px] font-medium text-foreground/90">
          {label} {required && <span className="text-type">*</span>}
        </label>
      )}
      <div className={cn("field px-3.5 py-2.5", error && "border-destructive/60")}>
        <textarea ref={ref} id={fid} aria-invalid={!!error} className="w-full resize-none bg-transparent text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground/70" {...props} />
      </div>
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
});
