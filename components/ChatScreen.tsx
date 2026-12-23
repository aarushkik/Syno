"use client";
import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { download, exportChatMarkdown, safeFileName } from "@/lib/app/export";
import { buildPack, scopeOf } from "@/lib/app/request";
import type { Message, Pin } from "@/lib/storage/types";
import { Composer } from "./Composer";
import { go, run, useWs, ws } from "./hooks";
import { MessageItem } from "./MessageItem";
import { HandoffDialog, PasteDialog } from "./Handoff";
import { AskName, Confirm } from "./Modal";
import { SendPanel } from "./SendPanel";
import { SidePanel } from "./SidePanel";

const NO_MESSAGES: Message[] = [];
const NO_PINS: Pin[] = [];

export function ChatScreen({ id, panelOpen, setPanel }: { id: string; panelOpen: boolean; setPanel: (open: boolean) => void }) {
  const chat = useWs((s) => s.chats.find((c) => c.id === id))!;
  const scope = scopeOf(chat);
  const loaded = useWs((s) => !!s.messages[id] && !!s.pins[scope]);
  const messages = useWs((s) => s.messages[id]) ?? NO_MESSAGES;
  const pins = useWs((s) => s.pins[scope]) ?? NO_PINS;
  const running = useWs((s) => !!s.running[id]);
  const models = useWs((s) => s.models);
  const project = useWs((s) => s.projects.find((p) => p.id === chat.projectId));
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState<"rename" | "delete" | "handoff" | "paste" | null>(null);

  useEffect(() => run(ws.openChat(id)), [id]);

  // The panel follows typing, but never makes typing wait.
  const state = useDeferredValue(useWs((s) => s));
  const model = models?.find((m) => m.id === chat.modelId);
  const inputs = [state.drafts[id], state.messages[id], state.pins[scope], state.files[scope], state.notes[scope], state.settings, state.projects, state.chats.find((c) => c.id === id), model];
  const packed = useMemo(() => {
    const current = state.chats.find((c) => c.id === id);
    if (!model || !current || !state.messages[id] || !state.pins[scope]) return null;
    return buildPack(state, current, model, state.drafts[id] ?? "", state.messages[id]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the parts of state that matter
  }, inputs);

  const act = useCallback(async (action: Promise<string | null>) => {
    setProblem(null);
    setProblem(await action);
  }, []);
  const onRetry = useCallback((modelId?: string) => void act(ws.retry(id, modelId)), [act, id]);
  const onPin = useCallback((text: string, messageId: string) => run(ws.addPin(id, text, messageId)), [id]);
  const onBranch = useCallback((messageId: string) => run(ws.branch(id, messageId).then((b) => go(`/chat/${b.id}`))), [id]);

  // Stay at the bottom while an answer arrives, unless the reader scrolled up.
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [messages, loaded]);

  const lastAsk = messages.findLastIndex((m) => m.role === "user");
  let modelBefore: string | undefined;

  return (
    <>
      <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line px-4 py-2">
          <div className="min-w-0 flex-1 basis-full sm:basis-48">
            {project && <a href={`#/project/${project.id}`} className="block truncate text-sm text-accent hover:underline">{project.name}</a>}
            <h1 className="truncate text-lg font-bold">{chat.title}</h1>
          </div>
          <button className="btn" disabled={!loaded} onClick={() => setAsking("handoff")}>Handoff</button>
          <button className="btn" disabled={!loaded || running} onClick={() => setAsking("paste")}>Paste answer back</button>
          <button className="link" onClick={() => setAsking("rename")}>Rename</button>
          <button className="link" disabled={!messages.length} onClick={() => download(`${safeFileName(chat.title)}.md`, exportChatMarkdown(chat, messages), "text/markdown")}>Export</button>
          <button className="link" onClick={() => setAsking("delete")}>Delete</button>
        </div>
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-6" tabIndex={0} role="region" aria-label="Messages"
          onScroll={(e) => { const el = e.currentTarget; follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}>
          <div className="mx-auto max-w-[44rem]">
            {loaded && !messages.length && (
              <div className="py-8">
                <h2 className="text-2xl font-bold">Ask your first question</h2>
                <p className="mt-2 text-soft">{models?.length === 0 ? "Type a question below, then choose Handoff to ask any AI app." : "Type a question below and press Send. You can change models at any time. “What gets sent” shows exactly what the model will read."}</p>
              </div>
            )}
            {messages.map((m, i) => {
              const switched = m.role === "assistant" && !!modelBefore && modelBefore !== m.modelName;
              if (m.role === "assistant") modelBefore = m.modelName;
              return <MessageItem key={m.id} message={m} switched={switched} pins={pins} models={models} busy={running}
                last={i === messages.length - 1 && i > lastAsk} onRetry={onRetry} onPin={onPin} onBranch={onBranch} />;
            })}
          </div>
        </div>
        <p role="status" className="sr-only">{running ? "The AI is answering." : messages.at(-1)?.role === "assistant" ? "The answer has ended." : ""}</p>
        <Composer chat={chat} scope={scope} packed={packed} running={running} problem={problem} onOpenPanel={() => setPanel(true)}
          onSend={(text) => { follow.current = true; void act(ws.send(id, text)); }} />
      </main>
      <SidePanel side="right" label="What gets sent" open={panelOpen} onClose={() => setPanel(false)}>
        <SendPanel chat={chat} scope={scope} packed={packed} model={model} noAi={models?.length === 0} />
      </SidePanel>
      {asking === "handoff" && <HandoffDialog chat={chat} onClose={() => setAsking(null)} />}
      {asking === "paste" && <PasteDialog chatId={id} onClose={() => setAsking(null)} />}
      {asking === "rename" && <AskName title="Rename chat" label="Chat name" initial={chat.title} action="Rename" onClose={() => setAsking(null)} onSave={(name) => run(ws.renameChat(id, name))} />}
      {asking === "delete" && <Confirm title="Delete this chat?" text={`“${chat.title}” and its messages will be gone for good.${chat.projectId ? " The project's pins and files stay." : ""}`} action="Delete chat"
        onClose={() => setAsking(null)} onConfirm={() => { go("/"); run(ws.deleteChat(id)); }} />}
    </>
  );
}
