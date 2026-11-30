"use client";
/**
 * The chat column: top bar, thread (or the welcome state), composer, optional
 * files panel and the guided tour. Orchestrates send / stop / regenerate / edit
 * against the mock store and fake streaming engine, and enforces the two caps
 * the server will enforce for real: per-user daily messages and the monthly credit.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { toast } from "sonner";
import type { Attachment, Message, ModelId, Skill, UserType } from "@/lib/types";
import { COMPANY, USER_TYPES } from "@/lib/user-types";
import { useStore } from "@/lib/store";
import { useChatMessages, useDailyCount, useSkillsFor, useUsage, useUserSpend } from "@/hooks/use-selectors";
import { startStream, stopStream, useStream } from "@/lib/chat/stream";
import { allAvailable } from "@/lib/chat/files";
import { useCurrentUser } from "@/hooks/use-current-user";
import { greetingFor, timeGreeting } from "@/lib/greetings";
import { useChatShell } from "./chat-shell-context";
import { TopBar } from "./top-bar";
import { MessageItem } from "./message-item";
import { Composer } from "./composer";
import { RightPanel } from "./right-panel";
import { Tour, useTour } from "./tour";
import { Mascot } from "@/components/mascot/mascot";
import { Button } from "@/components/ui/button";

export function ChatView({ chatId }: { chatId: string | null }) {
  const user = useCurrentUser()!;
  const router = useRouter();
  const { openSidebar } = useChatShell();

  const chat = useStore((s) => s.chats.find((c) => c.id === chatId && c.userId === user.id) ?? null);
  const messages = useChatMessages(chatId);
  const settings = useStore((s) => s.typeSettings[user.type]);
  const usage = useUsage();
  const dailyUsed = useDailyCount(user.id);
  const mySpend = useUserSpend(user.id);
  const myCreditUsed = user.creditBudgetUsd > 0 && mySpend >= user.creditBudgetUsd;
  const blocked = user.creditsPaused
    ? "Your credits are paused by an admin. Your chats are safe; ask an admin to resume."
    : myCreditUsed
      ? `You have used your $${user.creditBudgetUsd} credit for this month. Ask an admin for more.`
      : null;
  const activeMessageId = useStream((s) => s.activeMessageId);
  const activeChatId = useStream((s) => s.activeChatId);
  const startTour = useTour((s) => s.start);

  const [panelOpen, setPanelOpen] = useState(false);
  const [armed, setArmed] = useState<Skill | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const [pendingModel, setPendingModel] = useState<ModelId>(settings.defaultModel);

  const model: ModelId = chat?.model ?? pendingModel;
  const busy = !!activeMessageId && activeChatId === (chatId ?? "");
  const skills = useSkillsFor(user.type);
  const attachments = useMemo(() => messages.flatMap((m) => m.attachments ?? []), [messages]);
  const outOfCredit = usage.pct >= 100;
  const overDaily = dailyUsed >= COMPANY.dailyMessageCap;

  // First visit: start the guided tour once.
  useEffect(() => {
    if (!user.tourDone && chatId === null) {
      const t = setTimeout(startTour, 500);
      return () => clearTimeout(t);
    }
  }, [user.tourDone, chatId, startTour]);

  // Redirect if the chat does not exist or belongs to someone else (RLS stand-in).
  useEffect(() => {
    if (chatId && useStore.getState().hydrated && !chat) router.replace("/chat");
  }, [chatId, chat, router]);

  // Auto-follow the stream unless the reader has scrolled up.
  const scrollRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  }, [messages]);
  useEffect(() => {
    stickRef.current = true;
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatId]);

  async function send(text: string, files: Attachment[], skill?: Skill) {
    if (outOfCredit) { router.push("/paused"); return; }
    if (files.length && !(await allAvailable(files.map((f) => f.id)))) {
      toast.error("One of the attached files is no longer available. Remove it and attach it again.");
      return;
    }
    if (blocked) { toast.error(blocked); return; }
    if (overDaily) { toast.error(`You've reached today's limit of ${COMPANY.dailyMessageCap} messages. It resets at midnight.`); return; }

    const st = useStore.getState();
    let target = chat;
    try {
      if (!target) {
        target = await st.createChat(user.id, pendingModel);
        router.replace(`/chat/${target.id}`);
      }
      // Edit: the server deletes the old message and saves the new one in a single step.
      let replaceFrom: string | undefined;
      if (editing) {
        st.deleteMessagesFrom(target.id, editing.id, true);
        replaceFrom = editing.id;
        setEditing(null);
      }
      setDraft(undefined);
      setArmed(null);
      const userMsg = st.addMessage({ chatId: target.id, role: "user", content: text || `(${files.map((f) => f.name).join(", ")})`, attachments: files, skillId: skill?.id });
      st.autoTitle(target.id, text || files[0]?.name || "New chat");
      st.incrementDaily(user.id);
      stickRef.current = true;
      streamReply(target.id, userMsg, { replaceFrom });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send");
    }
  }

  /** Sends the user's own text; the server applies the skill template and builds the prompt. */
  function streamReply(targetChatId: string, userMsg: Message, opts: { replaceFrom?: string; regenerate?: boolean } = {}) {
    const st = useStore.getState();
    const assistant = st.addMessage({ chatId: targetChatId, role: "assistant", content: "", streaming: true, model });
    startStream({
      chatId: targetChatId, userId: user.id, messageId: assistant.id, type: user.type, model,
      userTempId: opts.regenerate ? undefined : userMsg.id,
      content: userMsg.content, skillId: userMsg.skillId, attachments: userMsg.attachments,
      replaceFrom: opts.replaceFrom, regenerate: opts.regenerate,
    });
  }

  function regenerate() {
    if (!chat || busy) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;
    const prevUser = [...messages].reverse().find((m) => m.role === "user");
    if (!prevUser) return;
    if (outOfCredit) { router.push("/paused"); return; }
    const st = useStore.getState();
    st.deleteMessagesFrom(chat.id, last.id, true);
    st.incrementDaily(user.id);
    streamReply(chat.id, prevUser, { regenerate: true });
  }

  const lastUserId = [...messages].reverse().find((m) => m.role === "user")?.id;
  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant")?.id;
  const composerKey = editing ? `edit-${editing.id}` : armed ? `armed-${armed.id}` : draft ? `draft-${draft.length}-${draft.slice(0, 8)}` : "composer";

  return (
    <div className="relative flex min-h-0 flex-1">
      <div className="mesh-type pointer-events-none absolute inset-x-0 top-0 h-64 opacity-50" />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <TopBar
          chat={chat}
          type={user.type}
          model={model}
          thinking={busy}
          onModelChange={(m) => (chat ? useStore.getState().setChatModel(chat.id, m) : setPendingModel(m))}
          onRename={(t) => chat && useStore.getState().renameChat(chat.id, t)}
          onOpenSidebar={openSidebar}
          onTogglePanel={() => setPanelOpen((v) => !v)}
          onStartTour={startTour}
          panelOpen={panelOpen}
        />

        <div
          ref={scrollRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
          className="scroll-thin flex min-h-0 flex-1 flex-col overflow-y-auto"
        >
          {messages.length === 0 ? (
            <Welcome type={user.type} name={user.fullName.split(" ")[0]} />
          ) : (
            <div className="mx-auto w-full max-w-3xl flex-1 space-y-7 px-4 py-7 sm:px-6">
              {messages.map((m) => (
                <MessageItem
                  key={m.id}
                  message={m}
                  type={user.type}
                  skills={skills}
                  userInitials={user.fullName.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
                  isLastUser={m.id === lastUserId}
                  isLastAssistant={m.id === lastAssistantId}
                  busy={busy}
                  onEdit={(msg) => setEditing(msg)}
                  onRegenerate={regenerate}
                  onRate={(id, r) => useStore.getState().rateMessage(id, r)}
                />
              ))}
              <div className="h-2" />
            </div>
          )}
          {messages.length > 0 && (
            <div aria-hidden className="pointer-events-none sticky bottom-[150px] z-0 hidden h-0 justify-end pr-6 xl:flex">
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="-translate-y-full">
                <Mascot type={user.type} size={132} pose={busy ? "thinking" : "idle"} />
              </motion.div>
            </div>
          )}

          {outOfCredit ? (
            <PausedCard type={user.type} />
          ) : (
            <Composer
              key={composerKey}
              skills={skills}
              busy={busy}
              disabled={overDaily || !!blocked}
              disabledReason={blocked ?? `Daily limit of ${COMPANY.dailyMessageCap} messages reached — back tomorrow`}
              fileUploadAllowed={settings.fileUploadAllowed}
              initialText={editing?.content ?? draft}
              initialSkill={armed}
              editing={!!editing}
              onCancelEdit={() => setEditing(null)}
              onSend={send}
              onStop={() => stopStream()}
              mascotName={USER_TYPES[user.type].mascot}
            />
          )}
        </div>
      </div>
      {panelOpen && <RightPanel attachments={attachments} skills={skills} type={user.type} onClose={() => setPanelOpen(false)} onPickSkill={(s) => { setDraft(undefined); setArmed(s); }} />}

      <Tour
        type={user.type}
        onFinish={() => useStore.getState().updateUser(user.id, { tourDone: true })}
        onDemo={(prompt) => send(prompt, [])}
      />
    </div>
  );
}

/** Welcome state: mascot greeting and the day's note from the teammate. */
function Welcome({ type, name }: { type: UserType; name: string }) {
  const meta = USER_TYPES[type];
  const g = greetingFor(type);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-8 text-center">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="flex flex-col items-center">
        <Mascot type={type} size={150} pose="wave" priority />
        <h2 className="mt-1 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">{timeGreeting()}, {name}.</h2>
        <p className="mt-1.5 text-muted-foreground">{g.line}</p>
      </motion.div>

      {/* Daily note from the teammate */}
      <motion.figure initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="relative mt-6 w-full max-w-xl overflow-hidden rounded-2xl border border-type/20 bg-type-tint px-5 py-4 text-left">
        <div aria-hidden className="absolute -right-8 -top-8 size-28 rounded-full bg-type/15 blur-2xl" />
        <div className="relative flex items-start gap-3">
          <span className="font-display text-4xl leading-none text-type/50">&ldquo;</span>
          <div className="min-w-0">
            <blockquote className="text-[15px] leading-relaxed">{g.quote}</blockquote>
            <figcaption className="mt-1.5 text-xs text-muted-foreground">{g.by} · today&apos;s note from {meta.mascot}</figcaption>
          </div>
        </div>
      </motion.figure>

    </div>
  );
}

function PausedCard({ type }: { type: UserType }) {
  const meta = USER_TYPES[type];
  return (
    <div className="sticky bottom-0 px-4 pb-4 pt-6 sm:px-6">
      <div className="surface-float mx-auto flex max-w-3xl items-center gap-4 rounded-3xl p-4">
        <Mascot type={type} pose="sleeping" size={64} />
        <div className="min-w-0 flex-1">
          <div className="font-display font-bold">Paused until next month</div>
          <p className="text-sm text-muted-foreground">The team&apos;s shared credit is used up. {meta.mascot} is napping; your chats are safe.</p>
        </div>
        <Button asChild variant="ghost" className="btn-soft rounded-full"><Link href="/paused">Details</Link></Button>
      </div>
    </div>
  );
}
