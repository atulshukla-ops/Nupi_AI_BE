"use client";
/**
 * One message. Assistant replies render as a soft card with the mascot avatar,
 * name, model and time, plus a hover toolbar (copy, regenerate, rate).
 * User messages are right-aligned bubbles with the sender's initials and an
 * edit action on the latest one.
 */
import { useState } from "react";
import { motion } from "motion/react";
import { Check, Copy, FileText, Image as ImageIcon, Pencil, RefreshCw, ThumbsDown, ThumbsUp } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Message, Skill, UserType } from "@/shared/types";
import { MODELS, USER_TYPES } from "@/shared/user-types";
import { Mascot } from "@/components/mascot/mascot";
import { Markdown } from "./markdown";
import { SkillIcon } from "./skill-icon";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface Props {
  message: Message;
  type: UserType;
  skills: Skill[];
  userInitials: string;
  isLastUser: boolean;
  isLastAssistant: boolean;
  busy: boolean;
  onEdit: (m: Message) => void;
  onRegenerate: () => void;
  onRate: (id: string, r: "up" | "down" | null) => void;
}

const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

export function MessageItem({ message: m, type, skills, userInitials, isLastUser, isLastAssistant, busy, onEdit, onRegenerate, onRate }: Props) {
  const [copied, setCopied] = useState(false);
  const skill = m.skillId ? skills.find((s) => s.id === m.skillId) : undefined;
  const meta = USER_TYPES[type];

  function copy() {
    navigator.clipboard.writeText(m.content).then(() => { setCopied(true); toast.success("Copied"); setTimeout(() => setCopied(false), 1200); });
  }

  if (m.role === "user") {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="group flex items-end justify-end gap-2.5">
        <div className="flex max-w-[85%] flex-col items-end sm:max-w-[72%]">
          {skill && (
            <span className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-type/20 bg-type-soft px-2 py-0.5 text-[11px] font-medium text-type">
              <SkillIcon name={skill.icon} size={14} /> /{skill.slug}
            </span>
          )}
          <div className="rounded-[22px] rounded-br-md bg-type-tint px-4 py-3 text-[0.95rem] leading-relaxed whitespace-pre-wrap shadow-[var(--highlight),var(--shadow-xs)] ring-1 ring-type/15">
            {m.content}
            {m.attachments && m.attachments.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {m.attachments.map((a) => (
                  <span key={a.id} className="inline-flex items-center gap-1 rounded-lg bg-card px-2 py-1 text-xs ring-1 ring-border/70">
                    {a.mime.startsWith("image/") ? <ImageIcon className="size-3 text-type" /> : <FileText className="size-3 text-type" />}
                    <span className="max-w-[160px] truncate">{a.name}</span>
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground">
            {isLastUser && !busy && <IconBtn label="Edit message" onClick={() => onEdit(m)}><Pencil /></IconBtn>}
            <span className="opacity-0 transition group-hover:opacity-100">{time(m.createdAt)}</span>
          </div>
        </div>
        <span className="mb-6 grid size-8 shrink-0 place-items-center rounded-full bg-foreground text-[11px] font-semibold text-background">{userInitials}</span>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="group flex gap-3">
      <Mascot type={type} size={40} pose={m.streaming ? "thinking" : "still"} halo={false} className="mt-1 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className={cn("relative rounded-[22px] rounded-tl-md border border-border/60 bg-card px-4 py-3.5 shadow-[var(--highlight),var(--shadow-xs)] backdrop-blur-sm sm:px-5", m.streaming && "ring-1 ring-type/20")}>
          <span aria-hidden className="absolute inset-y-4 left-0 w-[3px] rounded-r-full bg-type/70" />
          <div className="mb-1.5 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="font-display font-semibold text-foreground">{meta.mascot}</span>
            {m.model && <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium">{MODELS[m.model].short}</span>}
            {m.stopped && <span className="text-[10px] italic">stopped</span>}
            <span className="ml-auto text-[10px] opacity-0 transition group-hover:opacity-100">{time(m.createdAt)}</span>
          </div>
          {m.content ? (
            <div className={cn(m.streaming && "cursor-blink")}><Markdown content={m.content} /></div>
          ) : (
            <div className="flex h-6 items-center gap-1" aria-label="Thinking">
              {[0, 1, 2].map((i) => <span key={i} className="size-1.5 animate-bounce rounded-full bg-type/70" style={{ animationDelay: `${i * 0.15}s` }} />)}
            </div>
          )}
        </div>
        {!m.streaming && (
          <div className="mt-1.5 flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100 [@media(hover:none)]:opacity-100">
            <IconBtn label="Copy" onClick={copy}>{copied ? <Check /> : <Copy />}</IconBtn>
            {isLastAssistant && !busy && <IconBtn label="Regenerate" onClick={onRegenerate}><RefreshCw /></IconBtn>}
            <span className="mx-1 h-3 w-px bg-border" />
            <IconBtn label="Good reply" active={m.rating === "up"} onClick={() => onRate(m.id, m.rating === "up" ? null : "up")}><ThumbsUp /></IconBtn>
            <IconBtn label="Bad reply" active={m.rating === "down"} onClick={() => onRate(m.id, m.rating === "down" ? null : "down")}><ThumbsDown /></IconBtn>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function IconBtn({ label, onClick, children, active }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" onClick={onClick} aria-label={label} className={cn("rounded-full text-muted-foreground hover:text-foreground", active && "bg-type-soft text-type")}>{children}</Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
