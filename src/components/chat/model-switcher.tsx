"use client";
/** Model switcher: a popover of model cards with speed / quality / cost dots. Applies per chat. */
import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import type { ModelId } from "@/shared/types";
import { MODELS } from "@/shared/user-types";
import { Icon3D } from "@/components/shared/icon3d";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const ICON: Record<ModelId, string> = { "claude-fable-5-1": "brain", "claude-opus-5-5": "crown", "claude-sonnet-5-5": "bolt", "claude-haiku-5-5": "rocket" };

export function ModelSwitcher({ value, onChange, options, recommended }: { value: ModelId; onChange: (m: ModelId) => void; options: ModelId[]; recommended: ModelId }) {
  const [open, setOpen] = useState(false);
  const cur = MODELS[value];
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="btn-soft inline-flex h-9 items-center gap-1.5 rounded-full pl-1.5 pr-2.5 text-xs font-semibold" aria-label={`Model: ${cur.label}, change`}>
          <Icon3D name={ICON[value]} size={22} />
          <span className="hidden sm:inline">{cur.short}</span>
          <ChevronDown className="size-3.5 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[380px] rounded-3xl border-border/70 p-2 shadow-lg">
        <div className="px-2 pb-2 pt-1">
          <div className="font-display text-sm font-bold">Choose a model</div>
          <div className="text-xs text-muted-foreground">Applies to this chat. Your team default is {MODELS[recommended].short}.</div>
        </div>
        <div className="space-y-1">
          {options.map((m) => {
            const meta = MODELS[m];
            const on = m === value;
            return (
              <motion.button key={m} type="button" whileTap={{ scale: 0.98 }} onClick={() => { onChange(m); setOpen(false); }}
                className={cn("flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition", on ? "border-type/40 bg-type-tint shadow-[0_0_0_3px_color-mix(in_oklch,var(--type)_14%,transparent)]" : "border-transparent hover:bg-muted")}>
                <span className={cn("mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl", on ? "bg-type-soft" : "bg-muted")}><Icon3D name={ICON[m]} size={26} /></span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="whitespace-nowrap text-sm font-semibold">{meta.short}</span>
                    <span className="whitespace-nowrap rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">{meta.tier}</span>
                    {m === recommended && <span className="whitespace-nowrap rounded-full bg-type-soft px-1.5 py-0.5 text-[10px] font-medium text-type">Team default</span>}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{meta.blurb}</span>
                  <span className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-muted-foreground"><Dots label="Speed" n={meta.speed} /><Dots label="Quality" n={meta.quality} /><Dots label="Cost" n={meta.cost} /></span>
                </span>
                {on && <Check className="mt-1 size-4 text-type" />}
              </motion.button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function Dots({ label, n }: { label: string; n: number }) {
  return (
    <span className="inline-flex items-center gap-1">{label}<span className="flex gap-0.5">{[1, 2, 3].map((i) => <span key={i} className={cn("size-1.5 rounded-full", i <= n ? "bg-type" : "bg-border")} />)}</span></span>
  );
}
