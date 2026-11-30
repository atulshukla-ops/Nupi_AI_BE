"use client";
/** Side panel with three tabs: Files in this chat, the team's Skills, and the Teammate card. */
import { useState } from "react";
import { FileText, Image as ImageIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Attachment, Skill, UserType } from "@/shared/types";
import { MODELS, USER_TYPES } from "@/shared/user-types";
import { Button } from "@/components/ui/button";
import { Mascot } from "@/components/mascot/mascot";
import { SkillIcon } from "./skill-icon";

type Tab = "files" | "skills" | "teammate";

export function RightPanel({ attachments, skills, type, onClose, onPickSkill }: { attachments: Attachment[]; skills: Skill[]; type: UserType; onClose: () => void; onPickSkill: (s: Skill) => void }) {
  const [tab, setTab] = useState<Tab>(attachments.length ? "files" : "skills");
  const meta = USER_TYPES[type];
  return (
    <aside className="hidden h-full w-80 shrink-0 flex-col border-l border-border/60 bg-sidebar/60 lg:flex">
      <div className="flex items-center gap-1 px-3 pt-3">
        {(["files", "skills", "teammate"] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn("rounded-full px-3 py-1.5 text-xs font-medium capitalize transition", tab === t ? "bg-card shadow-sm ring-1 ring-border/70" : "text-muted-foreground hover:text-foreground")}>
            {t}{t === "files" && attachments.length > 0 && <span className="ml-1 text-muted-foreground">{attachments.length}</span>}
          </button>
        ))}
        <Button variant="ghost" size="icon-xs" className="ml-auto rounded-full" onClick={onClose} aria-label="Close panel"><X /></Button>
      </div>
      <div className="scroll-thin flex-1 space-y-3 overflow-y-auto p-3">
        {tab === "files" && (attachments.length === 0 ? (
          <div className="surface rounded-2xl p-4 text-xs text-muted-foreground">Attach a PDF, Word file, text or image and it will show here. Up to 20 MB each.</div>
        ) : attachments.map((a) => (
          <div key={a.id} className="surface overflow-hidden rounded-2xl">
            {a.mime.startsWith("image/") && a.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={a.url} alt={a.name} className="aspect-video w-full object-cover" />
            ) : (
              <div className="grid aspect-video place-items-center bg-type-tint">{a.mime.startsWith("image/") ? <ImageIcon className="size-8 text-type" /> : <FileText className="size-8 text-type" />}</div>
            )}
            <div className="px-3 py-2"><div className="truncate text-xs font-medium" title={a.name}>{a.name}</div><div className="text-[11px] text-muted-foreground">{(a.size / 1024).toFixed(0)} KB · {label(a.mime)}</div></div>
          </div>
        )))}
        {tab === "skills" && (
          <>
            <p className="px-1 text-xs text-muted-foreground">{meta.mascot}&apos;s slash commands. Click to arm one, or type it in the composer.</p>
            {skills.map((s) => (
              <button key={s.id} onClick={() => onPickSkill(s)} className="surface lift flex w-full items-start gap-3 rounded-2xl p-3 text-left">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-type-soft"><SkillIcon name={s.icon} size={22} /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{s.name}</span>
                  <span className="block text-xs text-muted-foreground">{s.description}</span>
                  <code className="mt-1 inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">/{s.slug}</code>
                </span>
              </button>
            ))}
          </>
        )}
        {tab === "teammate" && (
          <div className="surface relative overflow-hidden rounded-3xl p-5 text-center">
            <div className="mesh-type absolute inset-0 opacity-70" />
            <div className="relative">
              <Mascot type={type} size={140} pose="wave" />
              <h3 className="mt-1 font-display text-xl font-extrabold">{meta.mascot}</h3>
              <p className="text-sm text-type">{meta.label} teammate</p>
              <p className="mt-2 text-sm text-muted-foreground">{meta.tagline} {meta.personality}.</p>
              <dl className="mt-4 grid grid-cols-2 gap-2 text-left text-xs">
                <div className="rounded-xl bg-card/80 p-2.5 ring-1 ring-border/70"><dt className="text-muted-foreground">Default model</dt><dd className="font-medium">{MODELS[meta.defaultModel].short}</dd></div>
                <div className="rounded-xl bg-card/80 p-2.5 ring-1 ring-border/70"><dt className="text-muted-foreground">Skills</dt><dd className="font-medium">{skills.length} commands</dd></div>
              </dl>
              <p className="mt-3 text-[11px] text-muted-foreground">Every reply is answered with NUPI&apos;s {meta.label} playbook applied, even plain questions.</p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function label(mime: string) {
  if (mime.includes("pdf")) return "PDF";
  if (mime.includes("word") || mime.includes("officedocument")) return "Word";
  if (mime.startsWith("image/")) return "Image";
  if (mime.startsWith("text/")) return "Text";
  return "File";
}
