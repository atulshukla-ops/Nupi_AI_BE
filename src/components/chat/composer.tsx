"use client";
/**
 * Composer dock: skill chips, slash-command palette, attachments, auto-growing
 * textarea and a toolbar. Typing "/" at the start opens the palette; arrows
 * and Enter pick a command, which arms that skill for the next message.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, CornerDownLeft, FileText, FolderOpen, Image as ImageIcon, LayoutGrid, Loader2, Paperclip, Slash, Sparkles, Square, Trash2, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Attachment, Skill } from "@/shared/types";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { SkillIcon } from "./skill-icon";

const MAX_BYTES = 20 * 1024 * 1024;
const TEAM_LABEL: Record<string, string> = { legal: "Legal", marketing: "Marketing", sales: "Sales", hr: "HR", qa: "QA", finance: "Finance" };
/** Skill ids are "<team>-<slug>"; label non-founder teams so a Founder can see where a skill comes from. */
const teamOf = (id: string) => TEAM_LABEL[id.split("-")[0]];
const ACCEPT = ".pdf,.docx,.txt,.md,.csv,.json,image/png,image/jpeg,image/gif,image/webp";

interface Props {
  skills: Skill[];
  busy: boolean;
  disabled?: boolean;
  disabledReason?: string;
  fileUploadAllowed: boolean;
  initialText?: string;
  /** Pre-armed skill (e.g. picked from the side panel). */
  initialSkill?: Skill | null;
  editing?: boolean;
  onCancelEdit?: () => void;
  onSend: (text: string, attachments: Attachment[], skill?: Skill) => void;
  onStop: () => void;
  mascotName: string;
}

export function Composer({ skills, busy, disabled, disabledReason, fileUploadAllowed, initialText, initialSkill, editing, onCancelEdit, onSend, onStop, mascotName }: Props) {
  const [text, setText] = useState(initialText ?? "");
  const [files, setFiles] = useState<Attachment[]>([]);
  /** Files being uploaded right now; sending waits for them. */
  const [uploading, setUploading] = useState(0);
  /** "My files": everything this person has uploaded before. null = not loaded yet. */
  const [libOpen, setLibOpen] = useState(false);
  const [library, setLibrary] = useState<Attachment[] | null>(null);
  const [activeSkill, setActiveSkill] = useState<Skill | null>(initialSkill ?? null);
  const [allOpen, setAllOpen] = useState(false);
  const [hiRaw, setHi] = useState<{ q: string | null; i: number }>({ q: null, i: 0 });
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Slash palette: open when the text is a single "/word" token.
  const slash = useMemo(() => {
    const m = /^\/([a-z0-9-]*)$/i.exec(text);
    return m ? m[1].toLowerCase() : null;
  }, [text]);
  const matches = useMemo(() => {
    if (slash === null) return [];
    return skills.filter((s) => s.slug.includes(slash) || s.name.toLowerCase().includes(slash)).slice(0, 8);
  }, [slash, skills]);
  // Highlight index resets whenever the query changes (no effect needed).
  const hi = hiRaw.q === slash ? Math.min(hiRaw.i, Math.max(0, matches.length - 1)) : 0;
  const setHiIdx = (f: number | ((h: number) => number)) => setHi({ q: slash, i: typeof f === "function" ? f(hi) : f });

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(el.scrollHeight, 220) + "px";
  }, [text]);

  const canSend = !disabled && !busy && uploading === 0 && (text.trim().length > 0 || files.length > 0) && slash === null;

  function arm(s: Skill) {
    setActiveSkill(s);
    setText("");
    taRef.current?.focus();
  }

  function submit() {
    if (!canSend) return;
    onSend(text.trim(), files, activeSkill ?? undefined);
    setText(""); setFiles([]); setActiveSkill(null);
  }

  /** Uploads each picked file to the server straight away; the message later carries only the file ids. */
  async function pickFiles(list: FileList | null) {
    if (!list) return;
    for (const f of Array.from(list)) {
      if (f.size > MAX_BYTES) { toast.error(`${f.name} is larger than 20 MB`); continue; }
      setUploading((n) => n + 1);
      try {
        const body = new FormData();
        body.append("file", f);
        const { file } = await api<{ file: Attachment }>("/api/files", { method: "POST", body });
        setFiles((p) => (p.some((x) => x.id === file.id) ? p : [...p, { ...file, url: f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined }]));
        setLibrary(null);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : `Could not upload ${f.name}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  async function openLibrary() {
    setLibOpen(true);
    try { setLibrary((await api<{ files: Attachment[] }>("/api/files")).files); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not load your files"); setLibrary([]); }
  }

  async function deleteFromLibrary(f: Attachment) {
    if (!window.confirm(`Delete ${f.name}? It is removed from every chat that used it and cannot be brought back.`)) return;
    try {
      await api(`/api/files/${f.id}`, { method: "DELETE" });
      setLibrary((p) => p?.filter((x) => x.id !== f.id) ?? null);
      setFiles((p) => p.filter((x) => x.id !== f.id));
    } catch (e) { toast.error(e instanceof Error ? e.message : "Could not delete the file"); }
  }

  return (
    <div className="pointer-events-none sticky bottom-0 z-10 bg-gradient-to-t from-background via-background/95 to-transparent px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-8 sm:px-6">
      <div className="pointer-events-auto relative mx-auto w-full max-w-3xl">
        {/* Skills tray */}
        {skills.length > 0 && (
          <div className="mb-3 flex items-center gap-2" data-tour="skills">
            <span className="hidden shrink-0 items-center gap-1 pl-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:inline-flex"><Sparkles className="size-3 text-type" /> Skills</span>
            <div className="no-scrollbar flex min-w-0 flex-1 gap-2 overflow-x-auto py-0.5 pr-6 [mask-image:linear-gradient(90deg,black_88%,transparent)]" role="toolbar" aria-label="Skills">
              {skills.slice(0, 5).map((s) => {
                const on = activeSkill?.id === s.id;
                return (
                  <Tooltip key={s.id}>
                    <TooltipTrigger asChild>
                      <motion.button
                        type="button"
                        disabled={disabled || busy}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          if (text.trim() && slash === null) { onSend(text.trim(), files, s); setText(""); setFiles([]); setActiveSkill(null); }
                          else if (on) setActiveSkill(null);
                          else arm(s);
                        }}
                        className={cn("inline-flex shrink-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-xs font-medium whitespace-nowrap", on ? "btn-type" : "btn-soft text-foreground/90", (disabled || busy) && "opacity-50")}
                        aria-pressed={on}
                      >
                        <span className={cn("grid size-6 place-items-center rounded-full", on ? "bg-white/25" : "bg-type-soft")}><SkillIcon name={s.icon} size={16} /></span>
                        {s.name}
                      </motion.button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs"><span className="font-mono text-[11px] opacity-70">/{s.slug}</span> · {s.description}</TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
            <button type="button" onClick={() => setAllOpen(true)} className="btn-soft inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium">
              <LayoutGrid className="size-3.5 text-type" /> All {skills.length}
            </button>
          </div>
        )}

        <Dialog open={libOpen} onOpenChange={setLibOpen}>
          <DialogContent className="flex max-h-[85dvh] flex-col p-0 sm:max-w-xl">
            <DialogHeader className="px-6 pt-6"><DialogTitle>My files</DialogTitle><DialogDescription>Files you have uploaded. Pick one to attach it to this message, in any chat. Only you can see them.</DialogDescription></DialogHeader>
            <div className="scroll-thin flex-1 space-y-1.5 overflow-y-auto p-6 pt-2">
              {library === null ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="size-4 animate-spin" /> Loading your files…</p>
              ) : library.length === 0 ? (
                <p className="text-sm text-muted-foreground">You have not uploaded any files yet. Use the paperclip to add one.</p>
              ) : library.map((f) => {
                const added = files.some((x) => x.id === f.id);
                return (
                  <div key={f.id} className="surface flex items-center gap-2 rounded-2xl p-2">
                    <button type="button" disabled={added} onClick={() => { setFiles((p) => [...p, f]); setLibOpen(false); taRef.current?.focus(); }} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left disabled:opacity-60">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-type-soft">{f.mime.startsWith("image/") ? <ImageIcon className="size-4 text-type" /> : <FileText className="size-4 text-type" />}</span>
                      <span className="min-w-0"><span className="block truncate text-sm font-medium">{f.name}</span><span className="block text-xs text-muted-foreground">{(f.size / 1024 / 1024).toFixed(1)} MB{added ? " · attached" : ""}</span></span>
                    </button>
                    <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => deleteFromLibrary(f)} aria-label={`Delete ${f.name}`}><Trash2 /></Button>
                  </div>
                );
              })}
            </div>
          </DialogContent>
        </Dialog>
        <Dialog open={allOpen} onOpenChange={setAllOpen}>
          <DialogContent className="flex max-h-[85dvh] flex-col p-0 sm:max-w-3xl">
            <DialogHeader className="px-6 pt-6"><DialogTitle>{mascotName}&apos;s skills</DialogTitle><DialogDescription>Pick one to arm it, then paste the text it should work on. Each is also a slash command.</DialogDescription></DialogHeader>
            <div className="scroll-thin grid flex-1 gap-2 overflow-y-auto p-6 pt-2 sm:grid-cols-2">
              {skills.map((s) => (
                <button key={s.id} type="button" onClick={() => { arm(s); setAllOpen(false); }} className="surface lift flex items-start gap-3 rounded-2xl p-3 text-left">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-type-soft"><SkillIcon name={s.icon} size={26} /></span>
                  <span className="min-w-0"><span className="block text-sm font-semibold">{s.name}</span><span className="block text-xs text-muted-foreground">{s.description}</span><span className="mt-1 flex items-center gap-1.5"><code className="inline-block rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">/{s.slug}</code>{teamOf(s.id) && <span className="rounded bg-type-soft px-1.5 py-0.5 text-[10px] font-medium text-type">{teamOf(s.id)}</span>}</span></span>
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>

        {/* Slash palette */}
        <AnimatePresence>
          {slash !== null && (
            <motion.div
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.18 }}
              className="surface-float absolute inset-x-0 bottom-full z-20 mb-2 overflow-hidden rounded-2xl"
              role="listbox"
              aria-label="Slash commands"
            >
              <div className="flex items-center justify-between border-b px-3 py-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5"><Slash className="size-3" /> Commands for {mascotName}</span>
                <span className="hidden sm:inline">↑↓ to move · Enter to pick · Esc to close</span>
              </div>
              {matches.length === 0 ? (
                <div className="px-3 py-4 text-sm text-muted-foreground">No command matches “/{slash}”.</div>
              ) : (
                <ul className="max-h-72 overflow-y-auto p-1.5">
                  {matches.map((s, i) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={i === hi}
                        onMouseEnter={() => setHiIdx(i)}
                        onClick={() => arm(s)}
                        className={cn("flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left", i === hi ? "bg-type-tint" : "hover:bg-muted")}
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-type-soft"><SkillIcon name={s.icon} size={20} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2 text-sm font-medium"><span className="truncate">{s.name}</span><code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-muted-foreground">/{s.slug}</code></span>
                          <span className="block truncate text-xs text-muted-foreground">{s.description}</span>
                        </span>
                        {i === hi && <CornerDownLeft className="size-3.5 text-muted-foreground" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div data-tour="composer" className={cn("surface-float rounded-[28px] border-border/80 bg-card p-2.5 transition-shadow focus-within:border-type/40 focus-within:shadow-[var(--highlight),var(--shadow-lg),0_0_0_5px_color-mix(in_oklch,var(--type)_12%,transparent)]", disabled && "opacity-70")}>
          <AnimatePresence>
            {(editing || activeSkill) && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <div className="mb-1 flex items-center gap-2 rounded-2xl bg-type-tint px-3 py-2 text-xs">
                  {activeSkill ? <SkillIcon name={activeSkill.icon} size={16} /> : null}
                  <span className="font-medium text-type">
                    {editing ? "Editing your last message" : <>{activeSkill!.name} <span className="font-mono opacity-70">/{activeSkill!.slug}</span> · paste or type the text to run it on</>}
                  </span>
                  <button className="ml-auto rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground" onClick={() => (editing ? onCancelEdit?.() : setActiveSkill(null))} aria-label="Cancel"><X className="size-3.5" /></button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {(files.length > 0 || uploading > 0) && (
            <div className="flex flex-wrap gap-1.5 px-1 pb-1">
              {files.map((f) => (
                <span key={f.id} className="inline-flex items-center gap-1.5 rounded-xl bg-muted px-2 py-1 text-xs">
                  {f.mime.startsWith("image/") ? <ImageIcon className="size-3.5 text-type" /> : <FileText className="size-3.5 text-type" />}
                  <span className="max-w-[180px] truncate">{f.name}</span>
                  <span className="text-muted-foreground">{(f.size / 1024 / 1024).toFixed(1)} MB</span>
                  <button onClick={() => setFiles((p) => p.filter((x) => x.id !== f.id))} className="rounded p-0.5 hover:bg-background" aria-label={`Remove ${f.name}`}><X className="size-3" /></button>
                </span>
              ))}
              {uploading > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-muted px-2 py-1 text-xs text-muted-foreground" role="status">
                  <Loader2 className="size-3.5 animate-spin" /> Uploading{uploading > 1 ? ` ${uploading} files` : ""}…
                </span>
              )}
            </div>
          )}
          <textarea
            ref={taRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (slash !== null && matches.length > 0) {
                if (e.key === "ArrowDown") { e.preventDefault(); setHiIdx((h) => (h + 1) % matches.length); return; }
                if (e.key === "ArrowUp") { e.preventDefault(); setHiIdx((h) => (h - 1 + matches.length) % matches.length); return; }
                if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); arm(matches[hi]); return; }
              }
              if (e.key === "Escape") { if (slash !== null) setText(""); else if (editing) onCancelEdit?.(); return; }
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
            }}
            disabled={disabled}
            autoFocus={editing}
            rows={1}
            placeholder={disabled ? disabledReason : activeSkill ? `Paste the text for /${activeSkill.slug}…` : `Message ${mascotName}, or type / for commands`}
            aria-label="Message"
            className="max-h-[220px] w-full resize-none bg-transparent px-3 py-2.5 text-[0.98rem] leading-relaxed outline-none placeholder:text-muted-foreground/70"
          />
          <div className="flex items-center justify-between px-1 pb-0.5">
            <div className="flex items-center gap-1">
              {fileUploadAllowed && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => fileRef.current?.click()} disabled={disabled} aria-label="Attach file"><Paperclip /></Button>
                  </TooltipTrigger>
                  <TooltipContent>PDF, Word, text or image · up to 20 MB</TooltipContent>
                </Tooltip>
              )}
              {fileUploadAllowed && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={openLibrary} disabled={disabled} aria-label="My files"><FolderOpen /></Button>
                  </TooltipTrigger>
                  <TooltipContent>My files: attach something you uploaded before</TooltipContent>
                </Tooltip>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => { setText("/"); taRef.current?.focus(); }} disabled={disabled || busy} aria-label="Slash commands"><Slash /></Button>
                </TooltipTrigger>
                <TooltipContent>Slash commands</TooltipContent>
              </Tooltip>
              <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
              <span className="ml-1 hidden text-[11px] text-muted-foreground sm:inline">Enter to send · Shift+Enter new line</span>
            </div>
            {busy ? (
              <button type="button" onClick={onStop} className="send-orb grid size-11 place-items-center rounded-full" aria-label="Stop generating">
                <Square className="relative size-3.5 fill-current" />
              </button>
            ) : (
              <motion.div animate={canSend ? { scale: [1, 1.06, 1] } : { scale: 1 }} transition={{ duration: 0.4 }}>
                <button type="button" onClick={submit} disabled={!canSend} className="send-orb grid size-11 place-items-center rounded-full" aria-label="Send">
                  <ArrowUp className="relative size-5" strokeWidth={2.5} />
                </button>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
