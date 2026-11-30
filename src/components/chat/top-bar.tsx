"use client";
/** Chat header: mascot avatar, inline-editable title, model switcher, team badge, guide and panel toggles. */
import { useState } from "react";
import { Check, CircleHelp, Menu, PanelRight, Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Chat, ModelId, UserType } from "@/shared/types";
import { USER_TYPES, modelsFor } from "@/shared/user-types";
import { Mascot } from "@/components/mascot/mascot";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ModelSwitcher } from "./model-switcher";
import { ThemeToggle } from "@/components/shared/theme-toggle";


interface Props {
  chat: Chat | null;
  type: UserType;
  model: ModelId;
  thinking: boolean;
  onModelChange: (m: ModelId) => void;
  onRename: (title: string) => void;
  onOpenSidebar: () => void;
  onTogglePanel: () => void;
  onStartTour: () => void;
  panelOpen: boolean;
}

export function TopBar({ chat, type, model, thinking, onModelChange, onRename, onOpenSidebar, onTogglePanel, onStartTour, panelOpen }: Props) {
  const meta = USER_TYPES[type];
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");

  function commit() {
    const v = draft.trim();
    if (v && chat) onRename(v);
    setEditing(false);
  }

  return (
    <header className="relative z-20 flex h-[60px] shrink-0 items-center gap-3 border-b border-border/60 bg-background/75 px-3 backdrop-blur-xl sm:px-4">
      <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={onOpenSidebar} aria-label="Open menu"><Menu /></Button>
      <Mascot type={type} size={34} pose={thinking ? "thinking" : "still"} halo={false} className="hidden shrink-0 md:inline-grid" />
      <div className="min-w-0 flex-1">
        {editing ? (
          <form onSubmit={(e) => { e.preventDefault(); commit(); }} className="flex items-center gap-1">
            <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Escape" && setEditing(false)} className="field h-8 w-full max-w-md px-2.5 text-sm font-semibold" aria-label="Chat title" />
            <Button type="submit" size="icon-xs" variant="ghost" aria-label="Save title"><Check /></Button>
          </form>
        ) : (
          <button
            type="button"
            disabled={!chat}
            onClick={() => { setDraft(chat?.title ?? ""); setEditing(true); }}
            className="group flex max-w-full items-center gap-1.5 rounded-lg px-1 py-0.5 text-left hover:bg-muted disabled:hover:bg-transparent"
            title={chat ? "Rename" : undefined}
          >
            <span className="truncate font-display text-[15px] font-semibold">{chat?.title ?? `New chat with ${meta.mascot}`}</span>
            {chat && <Pencil className="size-3 shrink-0 text-muted-foreground opacity-0 transition group-hover:opacity-100" />}
          </button>
        )}
        <div className="truncate text-[11px] text-muted-foreground">{thinking ? `${meta.mascot} is thinking…` : chat ? `with ${meta.mascot}` : meta.tagline}</div>
      </div>
      <div className="flex items-center gap-1.5 sm:gap-2" data-tour="badges">
        <ModelSwitcher value={model} onChange={onModelChange} options={modelsFor(type)} recommended={meta.defaultModel} />
      </div>
      <div className="ml-1 flex items-center gap-0.5 rounded-full border border-border/60 bg-card/60 p-0.5">
        <ThemeToggle className="size-8 rounded-full" />
        <Tooltip>
          <TooltipTrigger asChild><Button variant="ghost" size="icon-sm" className="rounded-full" onClick={onStartTour} aria-label="Replay the guide"><CircleHelp /></Button></TooltipTrigger>
          <TooltipContent>Replay the guide</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild><Button variant="ghost" size="icon-sm" className={cn("hidden rounded-full lg:inline-flex", panelOpen && "bg-muted")} onClick={onTogglePanel} aria-label="Toggle side panel"><PanelRight /></Button></TooltipTrigger>
          <TooltipContent>Files, skills and teammate</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
