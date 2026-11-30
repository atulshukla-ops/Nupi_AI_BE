"use client";
/**
 * Type settings: per type, edit the hidden system prompt, default model,
 * reply length, file-upload toggle and prebuilt skills (add, rename, disable, edit template).
 */
import { useState } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { useBudgetTotals, useTeamAllocation } from "@/hooks/use-selectors";
import type { ModelId, Skill, TypeSettings, UserType } from "@/shared/types";
import { MODELS, MODEL_ORDER, USER_TYPES, USER_TYPE_ORDER, typeStyle } from "@/shared/user-types";
import { cn } from "@/lib/utils";
import { Icon3D } from "@/components/shared/icon3d";
import { guessSkillIcon } from "@/lib/skill-icon-guess";
import { BookOpen, ChevronDown, Lightbulb } from "lucide-react";
import { SkillIcon } from "@/components/chat/skill-icon";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function TypesPage() {
  const [tab, setTab] = useState<UserType>("founder");
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Type settings</h1>
        <p className="text-sm text-muted-foreground">The hidden prompt is attached to every message a user of that type sends. Changes apply to new messages immediately, no code change needed.</p>
      </div>
      <Tabs value={tab} onValueChange={(v) => setTab(v as UserType)}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 bg-transparent p-0">
          {USER_TYPE_ORDER.map((t) => (
            <TabsTrigger key={t} value={t} style={typeStyle(t)} className="rounded-full border bg-card px-3 py-1.5 data-[state=active]:border-type data-[state=active]:bg-type-soft data-[state=active]:text-foreground">
              <span className="mr-1.5 size-2 rounded-full bg-type" /> {USER_TYPES[t].label}
            </TabsTrigger>
          ))}
        </TabsList>
        {USER_TYPE_ORDER.map((t) => (
          <TabsContent key={t} value={t} className="mt-4" style={typeStyle(t)}>
            <TypeEditor type={t} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function TypeEditor({ type }: { type: UserType }) {
  const settings = useStore((s) => s.typeSettings[type]);
  const update = useStore((s) => s.updateTypeSettings);
  const addSkill = useStore((s) => s.addSkill);
  const updateSkill = useStore((s) => s.updateSkill);
  const removeSkill = useStore((s) => s.removeSkill);
  const [prompt, setPrompt] = useState(settings.systemPrompt);
  const [editing, setEditing] = useState<Skill | "new" | null>(null);
  const meta = USER_TYPES[type];
  const dirty = prompt !== settings.systemPrompt;
  const totals = useBudgetTotals();
  const alloc = useTeamAllocation(type);
  const maxBudget = settings.monthlyBudgetUsd + totals.unallocated;

  return (
    <div className="space-y-4">
      <section className="surface rounded-3xl border p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className="grid size-14 place-items-center rounded-2xl bg-type-soft"><Icon3D name={({ founder: "crown", legal: "scales", marketing: "megaphone", sales: "handshake", hr: "heart", qa: "magnifier", finance: "calculator" } as Record<string, string>)[type]} size={34} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">{meta.label} · {meta.mascot}</h2>
            <p className="text-sm text-muted-foreground">{meta.who}. {meta.personality}.</p>
          </div>
        </div>
        <div className="mt-5 rounded-2xl bg-type-tint p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-[13px] font-medium">Monthly team budget</div>
              <p className="text-xs text-muted-foreground">Share of the ${totals.credit} company credit reserved for {meta.plural}. Per-person credits are assigned from it at approval.</p>
            </div>
            <div className="field flex items-center gap-1 px-3"><span className="text-muted-foreground">$</span>
              <input type="number" min={alloc.assigned} max={maxBudget} value={settings.monthlyBudgetUsd} onChange={(e) => { const v = Math.max(0, Math.min(maxBudget, Number(e.target.value) || 0)); if (v < alloc.assigned) { toast.error(`$${alloc.assigned.toFixed(0)} is already assigned to members`); return; } update(type, { monthlyBudgetUsd: v }); }} className="h-10 w-24 bg-transparent text-lg font-semibold outline-none" aria-label="Monthly team budget" />
            </div>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div><div className="text-muted-foreground">Assigned to members</div><div className="font-semibold">${alloc.assigned.toFixed(0)}</div></div>
            <div><div className="text-muted-foreground">Left to assign</div><div className="font-semibold text-type">${alloc.remaining.toFixed(0)}</div></div>
            <div><div className="text-muted-foreground">Company credit unallocated</div><div className={`font-semibold ${totals.unallocated < 0 ? "text-destructive" : ""}`}>${totals.unallocated.toFixed(0)} of ${totals.credit}</div></div>
          </div>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Default model">
            <Select value={settings.defaultModel} onValueChange={(v) => { update(type, { defaultModel: v as ModelId }); toast.success("Default model updated"); }}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {MODEL_ORDER.filter((m) => type === "founder" || m !== "claude-fable-5-1").map((m) => <SelectItem key={m} value={m}>{MODELS[m].label} <span className="text-xs text-muted-foreground">· {MODELS[m].tier}</span></SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Max reply length">
            <Select value={settings.maxReplyLength} onValueChange={(v) => update(type, { maxReplyLength: v as TypeSettings["maxReplyLength"] })}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="short">Short</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="long">Long</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="File upload">
            <div className="flex h-9 items-center gap-2">
              <Switch checked={settings.fileUploadAllowed} onCheckedChange={(v) => update(type, { fileUploadAllowed: v })} className="data-[state=checked]:bg-type" />
              <span className="text-sm">{settings.fileUploadAllowed ? "Allowed" : "Off"}</span>
            </div>
          </Field>
        </div>
      </section>

      <section className="surface rounded-3xl border p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Hidden system prompt</h2>
            <p className="text-sm text-muted-foreground">Users never see this. Six parts: who, tone, company facts, always, never, off-topic.</p>
          </div>
          <Button size="sm" disabled={!dirty} className="btn-type rounded-full px-4" onClick={() => { update(type, { systemPrompt: prompt }); toast.success("Prompt saved"); }}>
            <Save data-icon="inline-start" /> Save
          </Button>
        </div>
        <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={14} className="mt-3 font-mono text-[13px] leading-relaxed" />
        <div className="mt-1 text-right text-[11px] text-muted-foreground">{prompt.length} characters{dirty && " · unsaved"}</div>
      </section>

      <section className="surface rounded-3xl border p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Prebuilt skills</h2>
            <p className="text-sm text-muted-foreground">Buttons above the composer. Placeholders: <code className="rounded bg-muted px-1">{"{pasted text}"}</code>, <code className="rounded bg-muted px-1">{"{company policy}"}</code>.</p>
          </div>
          <Button size="sm" className="btn-type rounded-full px-4" onClick={() => setEditing("new")}><Plus data-icon="inline-start" /> Add skill</Button>
        </div>
        <LearnSkills mascot={meta.mascot} />
        <ul className="mt-4 divide-y">
          {settings.skills.map((k) => (
            <li key={k.id} className={cn("flex items-center gap-3 py-3", !k.enabled && "opacity-60")}>
              <Switch checked={k.enabled} onCheckedChange={(v) => updateSkill(type, k.id, { enabled: v })} aria-label={`Enable ${k.name}`} className="data-[state=checked]:bg-type" />
              <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setEditing(k)}>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-type-soft"><SkillIcon name={k.icon} size={22} /></span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-medium"><span className="truncate">{k.name}</span><code className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">/{k.slug}</code></span>
                  <span className="block truncate text-xs text-muted-foreground">{k.description}</span>
                </span>
              </button>
              <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive" onClick={() => { removeSkill(type, k.id); toast("Skill removed"); }} aria-label={`Remove ${k.name}`}><Trash2 /></Button>
            </li>
          ))}
        </ul>
      </section>

      <SkillDialog
        key={editing === "new" ? "new" : editing?.id ?? "none"}
        skill={editing === "new" ? null : editing}
        open={!!editing}
        onClose={() => setEditing(null)}
        onSave={(data) => {
          if (editing === "new") addSkill(type, { ...data, enabled: true });
          else if (editing) updateSkill(type, editing.id, data);
          toast.success("Skill saved");
          setEditing(null);
        }}
      />
    </div>
  );
}

function LearnSkills({ mascot }: { mascot: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 overflow-hidden rounded-2xl bg-type-tint ring-1 ring-type/10">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <span className="grid size-9 place-items-center rounded-xl bg-card"><Icon3D name="light" size={22} /></span>
        <span className="flex-1"><span className="block text-sm font-semibold">What is a skill, and how do I add one?</span><span className="block text-xs text-muted-foreground">Two-minute guide with an example you can copy.</span></span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="grid gap-4 border-t border-type/10 px-4 py-4 text-sm md:grid-cols-2">
          <div className="space-y-3">
            <div className="flex items-center gap-2 font-semibold"><BookOpen className="size-4 text-type" /> What a skill is</div>
            <p className="text-muted-foreground">A skill is a saved prompt with a blank in it. It shows up as a button above the composer and as a slash command. When someone taps it and pastes text, {mascot} fills the blank with their text and runs the prompt, with the team&apos;s hidden instructions already applied.</p>
            <ul className="space-y-1.5 text-muted-foreground">
              <li className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-type" /><span><strong className="text-foreground">Button name</strong> is what people see. Keep it a verb: &ldquo;Review this contract for risks&rdquo;.</span></li>
              <li className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-type" /><span><strong className="text-foreground">Slash command</strong> is the short name typed after a slash, like <code className="rounded bg-card px-1">/review-contract</code>. We suggest one from the button name.</span></li>
              <li className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-type" /><span><strong className="text-foreground">Prompt template</strong> is the instruction. It must contain <code className="rounded bg-card px-1">{"{pasted text}"}</code>, which is where the person&apos;s text goes.</span></li>
              <li className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-type" /><span>The icon is chosen for you from the wording. Disable a skill to hide it without deleting it.</span></li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-semibold"><Lightbulb className="size-4 text-type" /> Example</div>
            <div className="rounded-xl bg-card p-3 text-xs ring-1 ring-border/70">
              <div><span className="text-muted-foreground">Button name:</span> <span className="font-medium">Turn call notes into CRM format</span></div>
              <div className="mt-1"><span className="text-muted-foreground">Slash command:</span> <code>/crm-notes</code></div>
              <div className="mt-2 text-muted-foreground">Prompt template:</div>
              <pre className="mt-1 whitespace-pre-wrap rounded-lg bg-muted p-2 font-mono text-[11px] leading-relaxed">{"Turn the call notes below into CRM format: Company, Contact, Stage, Pain points, Next step, Follow-up date.\n\n{pasted text}"}</pre>
            </div>
            <p className="text-xs text-muted-foreground">Good templates say the format you want (table, bullets, word limit) and what to do when information is missing.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function SkillDialog({ skill, open, onClose, onSave }: { skill: Skill | null; open: boolean; onClose: () => void; onSave: (d: { name: string; slug: string; icon: string; description: string; template: string }) => void }) {
  const [name, setName] = useState(skill?.name ?? "");
  const [slug, setSlug] = useState(skill?.slug ?? "");
  const [description, setDescription] = useState(skill?.description ?? "");
  const [template, setTemplate] = useState(skill?.template ?? "");
  const cleanSlug = (slug || name).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const icon = skill && skill.name === name ? skill.icon : guessSkillIcon(`${name} ${description}`);
  const hasBlank = template.includes("{pasted text}");
  const valid = name.trim().length > 1 && cleanSlug.length > 1 && hasBlank;
  const sample = "Dear partner, thank you for joining the IRIS programme…";
  const preview = hasBlank ? template.replace("{pasted text}", sample) : template;
  const steps = [name.trim().length > 1, cleanSlug.length > 1, hasBlank];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="overflow-hidden p-0 sm:max-w-4xl">
        <div className="grid md:grid-cols-[1.1fr_0.9fr]">
          {/* Form */}
          <div className="p-6 sm:p-7">
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-2xl">{skill ? "Edit skill" : "New skill"}</DialogTitle>
              <DialogDescription>A skill is a saved prompt with a blank. People tap it, paste text, and it runs with the team&apos;s instructions applied.</DialogDescription>
            </DialogHeader>
            <ol className="mt-4 flex gap-1.5">{steps.map((ok, i) => <li key={i} className={cn("h-1.5 flex-1 rounded-full transition-colors", ok ? "bg-type" : "bg-muted")} />)}</ol>
            <div className="mt-5 space-y-4">
              <Field label="1 · Button name" hint="A verb people recognise, e.g. “Draft a partner welcome email”.">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Draft a partner welcome email" className="field h-12 w-full px-4 text-[15px] font-medium outline-none" autoFocus />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="2 · Slash command" hint="Suggested from the name.">
                  <div className="field flex h-12 items-center gap-1 px-4"><span className="font-mono text-muted-foreground">/</span><input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder={cleanSlug || "welcome-email"} className="w-full bg-transparent font-mono text-sm outline-none" /></div>
                </Field>
                <Field label="Short description" hint="Shown under the button.">
                  <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Warm first email for a new channel partner" className="field h-12 w-full px-4 text-sm outline-none" />
                </Field>
              </div>
              <Field label="3 · Prompt template" hint={hasBlank ? "The blank is in place. Everything else is your instruction." : "Add {pasted text} where the person's text should go."}>
                <div className={cn("field p-1", !hasBlank && template && "ring-1 ring-destructive/50")}>
                  <textarea value={template} onChange={(e) => setTemplate(e.target.value)} rows={7} placeholder={"Write a warm welcome email to the new channel partner described below. Under 120 words, one clear next step.\n\n{pasted text}"} className="w-full resize-none bg-transparent px-3 py-2 font-mono text-[13px] leading-relaxed outline-none" />
                  <div className="flex flex-wrap items-center gap-1.5 px-2 pb-1.5">
                    <button type="button" className="btn-soft rounded-full px-3 py-1 text-xs font-medium" onClick={() => setTemplate((t) => (t.trimEnd() + "\n\n{pasted text}").trimStart())}>+ Insert the blank</button>
                    <button type="button" className="btn-soft rounded-full px-3 py-1 text-xs font-medium" onClick={() => setTemplate((t) => (t ? t + " " : "") + "Answer as a table.")}>+ As a table</button>
                    <button type="button" className="btn-soft rounded-full px-3 py-1 text-xs font-medium" onClick={() => setTemplate((t) => (t ? t + " " : "") + "If information is missing, list what you need instead of guessing.")}>+ Handle gaps</button>
                  </div>
                </div>
              </Field>
            </div>
          </div>
          {/* Live preview */}
          <div className="relative border-t bg-type-tint p-6 sm:p-7 md:border-l md:border-t-0">
            <div className="absolute -right-10 -top-10 size-40 rounded-full bg-type/15 blur-3xl" />
            <div className="relative">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Live preview</div>
              <div className="mt-3 text-[11px] text-muted-foreground">Above the composer</div>
              <div className="mt-1.5 inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3.5 text-xs font-medium btn-soft">
                <span className="grid size-6 place-items-center rounded-full bg-type-soft"><SkillIcon name={icon} size={16} /></span>{name || "Button name"}
              </div>
              <div className="mt-4 text-[11px] text-muted-foreground">In the slash menu</div>
              <div className="surface mt-1.5 flex items-center gap-3 rounded-2xl p-2.5">
                <span className="grid size-9 place-items-center rounded-xl bg-type-soft"><SkillIcon name={icon} size={22} /></span>
                <span className="min-w-0 flex-1"><span className="flex items-center gap-2 text-sm font-medium"><span className="truncate">{name || "Button name"}</span><code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-muted-foreground">/{cleanSlug || "command"}</code></span><span className="block truncate text-xs text-muted-foreground">{description || "Short description"}</span></span>
              </div>
              <div className="mt-4 text-[11px] text-muted-foreground">What the model receives when someone pastes text</div>
              <div className="surface mt-1.5 max-h-56 overflow-y-auto rounded-2xl p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap">
                {preview ? preview.split(sample).map((part, i, arr) => <span key={i}>{part}{i < arr.length - 1 && <mark className="rounded bg-type-soft px-1 text-type">{sample}</mark>}</span>) : <span className="text-muted-foreground">Your template will appear here.</span>}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">The team&apos;s hidden instructions are added automatically. The icon is picked from your wording.</p>
            </div>
          </div>
        </div>
        <DialogFooter className="border-t bg-muted/30 px-6 py-4">
          <Button variant="ghost" className="btn-soft rounded-full" onClick={onClose}>Cancel</Button>
          <Button disabled={!valid} className="btn-type h-11 rounded-full px-6 font-semibold" onClick={() => onSave({ name: name.trim(), slug: cleanSlug, icon, description: description.trim(), template })}>{skill ? "Save changes" : "Add skill"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label className="text-xs">{label}</Label>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</div>;
}
