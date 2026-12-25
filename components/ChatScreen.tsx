"use client";
import { Archive, ArchiveRestore, ArrowDown, ArrowRightLeft, ChevronDown, ClipboardPaste, Download, Lightbulb, MessageSquarePlus, PenLine, Pencil, ReceiptText, Trash2, FolderInput } from "lucide-react";
import { use, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { download, exportChatMarkdown, safeFileName } from "@/lib/app/export";
import { EXAMPLE_TITLE } from "@/lib/app/sample";
import { count, listWords } from "@/lib/app/handover";
import { attachedTo } from "@/lib/app/attached";
import { planRequest, scopeOf, type Planned } from "@/lib/app/request";
import { activePath, parentKey } from "@/lib/app/tree";
import { aiColor } from "@/lib/models/brands";
import { formatCost } from "@/lib/models/cost";
import { estimateTokens } from "@/lib/packer/tokens";
import { AUTO } from "@/lib/router";
import type { Message, Pin, Scope, StoredFile } from "@/lib/storage/types";
import { Braid } from "./Braid";
import { addFiles, Composer, DemoNote } from "./Composer";
import { followUps } from "@/lib/app/follow-ups";
import { planSplit } from "@/lib/split";
import { SplitBar } from "./SplitBar";
import { AppPicker } from "./AppPicker";
import { wantsStyle } from "@/lib/style";
import { SkillChip, SkillDialog, StyleChip } from "./Chips";
import { HandoffDialog, PasteDialog } from "./Handoff";
import { about, go, run, useHash, useWs, ws } from "./hooks";
import { MessageItem } from "./MessageItem";
import { AskName } from "./Modal";
import { SendPanel } from "./SendPanel";
import { Header, Shell } from "./Shell";
import { MoveChat } from "./MoveChat";
import { DeleteChat } from "./Sidebar";
import { SidePanel } from "./SidePanel";
import { IconButton, Menu } from "./ui";

const NO_MESSAGES: Message[] = [];
const NO_PINS: Pin[] = [];
const NO_FILES: StoredFile[] = [];

/** Says so when the AI will only get part of an attached file. */
function shareRead(fileId: string, planned: Planned | null): string | undefined {
  const parts = planned?.packed?.report.filter((i) => i.fileId === fileId) ?? [];
  const size = (list: typeof parts) => list.reduce((n, i) => n + i.tokens, 0);
  const share = Math.round((size(parts.filter((i) => i.sent)) / (size(parts) || 1)) * 100);
  return !planned?.ok || !parts.length || share > 99 ? undefined : share < 1 ? "Not being sent" : `Too long to send whole: about ${share}% goes`;
}
const attachedNames = (files: StoredFile[], chat: { createdAt: number }, before: Message | undefined, m: Message) => attachedTo(files, chat, before, m.createdAt).map((f) => f.name).join(", ");

/** In a new chat of a project: what the AIs already know, so nobody types it again. */
function ProjectKnows({ id, scope }: { id: string; scope: Scope }) {
  const pins = useWs((s) => s.pins[scope]) ?? NO_PINS;
  const notes = useWs((s) => s.notes[scope]);
  const files = useWs((s) => s.files[scope]) ?? NO_FILES;
  const told = useWs((s) => !!s.projects.find((p) => p.id === id)?.instructions.trim());
  const things = [...count(pins.length + (notes ?? []).filter((n) => !n.done && n.text.trim()).length, "note"), ...count(files.filter((f) => !f.private).length, "file"), ...(told ? ["your instructions"] : [])];
  return <p className="mt-3 text-sm text-soft">{things.length ? `Already shared from this project: ${listWords(things)}. ` : "Notes and files you add to this project are shared with every chat in it. "}<a href={`#/project/${id}`} className="text-accent underline">Open the project</a></p>;
}

export function ChatScreen({ id, closePanel }: { id: string; closePanel: () => void }) {
  const { panelOpen, togglePanel } = use(Shell);
  const chat = useWs((s) => s.chats.find((c) => c.id === id))!;
  const scope = scopeOf(chat);
  const loaded = useWs((s) => !!s.messages[id] && !!s.pins[scope]);
  const all = useWs((s) => s.messages[id]) ?? NO_MESSAGES;
  const pins = useWs((s) => s.pins[scope]) ?? NO_PINS;
  const files = useWs((s) => s.files[scope]) ?? NO_FILES;
  const running = useWs((s) => !!s.running[id]);
  const models = useWs((s) => s.models);
  const modelsFailed = useWs((s) => s.modelsFailed);
  const draft = useWs((s) => s.drafts[id]) ?? "";
  const project = useWs((s) => s.projects.find((p) => p.id === chat.projectId));
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState<"rename" | "delete" | "move" | "handoff" | "paste" | "apps" | "skill" | null>(null);
  const [pasteFrom, setPasteFrom] = useState("");

  // Another tab can move this chat to a project, and then there are other pins and files to load.
  useEffect(() => run(ws.openChat(id)), [id, scope]);

  const path = useMemo(() => activePath(all, chat.choices), [all, chat.choices]);
  const versions = useMemo(() => Map.groupBy(all, parentKey), [all]);

  // The panel follows typing, but never makes typing wait.
  const state = useDeferredValue(useWs((s) => s));
  const later = state.chats.find((c) => c.id === id);
  const inputs = [state.drafts[id], state.messages[id], state.pins[scope], state.files[scope], state.notes[scope], state.settings, state.projects, state.models, state.resting, later];
  const planned = useMemo(() => {
    const messages = state.messages[id];
    if (!later || !messages || !state.pins[scope] || !state.models?.length) return null;
    return planRequest(state, later, state.drafts[id] ?? "", activePath(messages, later.choices));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the parts of state that matter
  }, inputs);

  const [picks, setPicks] = useState<Record<number, string>>({});
  const [shownPart, setShownPart] = useState(0);
  const hasStyle = useWs((s) => !!s.settings.style);
  const splitOn = useWs((s) => s.settings.split);
  const plan = useMemo(() => {
    const messages = state.messages[id];
    if (!later || !messages || !state.pins[scope]) return null;
    return planSplit(state, later, state.drafts[id] ?? "", activePath(messages, later.choices), picks);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the parts of state that matter
  }, [...inputs, picks]);
  const splitting = splitOn && plan ? plan : null;
  // Choices for parts belong to one prompt.
  const parts = plan?.parts.length ?? 0;
  useEffect(() => { setPicks({}); setShownPart(0); }, [parts]);
  const shown = splitting?.parts[shownPart]?.planned ?? planned;
  const stuck = splitting ? splitting.problem : planned && !planned.ok ? planned.problem : null;

  const act = useCallback(async (action: Promise<string | null>) => {
    setProblem(null);
    setProblem(await action);
  }, []);
  // The example is a story, so it opens at its beginning.
  const follow = useRef(chat.title !== EXAMPLE_TITLE);
  const onRetry = useCallback((modelId?: string) => { follow.current = true; void act(ws.retry(id, modelId)); }, [act, id]);
  const onRegenerate = useCallback((answerId: string, modelId?: string) => { follow.current = true; void act(ws.regenerate(id, answerId, modelId)); }, [act, id]);
  const onEdit = useCallback((messageId: string, text: string) => { follow.current = true; void act(ws.edit(id, messageId, text)); }, [act, id]);
  const onPin = useCallback((text: string, messageId: string) => run(ws.addPin(id, text, messageId)), [id]);
  const onBranch = useCallback((messageId: string) => run(ws.branch(id, messageId).then((b) => go(`/chat/${b.id}`))), [id]);
  const onRetryPart = useCallback((messageId: string, part: number, modelId?: string) => void act(ws.retryPart(id, messageId, part, modelId)), [act, id]);
  const onVersion = useCallback((messageId: string) => run(ws.showVersion(id, messageId)), [id]);

  const latest = path.at(-1);
  const ideas = !running && !draft && latest?.role === "assistant" && latest.status === "complete" && models?.length ? followUps(latest.skill, latest.content) : [];

  // Stay at the bottom while an answer arrives, unless the reader scrolled up.
  const scroller = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const measure = () => {
    const el = scroller.current;
    if (!el) return;
    const left = el.scrollHeight - el.scrollTop - el.clientHeight;
    follow.current = left < 60;
    setAway(left > 240);
  };
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (follow.current) el.scrollTop = el.scrollHeight;
    // An answer can grow below someone who is reading further up.
    setAway(el.scrollHeight - el.scrollTop - el.clientHeight > 240);
  }, [path, loaded, ideas.length]);

  // A search result opens the chat at the message that was found.
  const wantedMessage = new URLSearchParams(useHash().split("?")[1]).get("m");
  const tried = useRef("");
  useEffect(() => {
    if (!loaded || !wantedMessage) return;
    follow.current = false;
    if (tried.current !== wantedMessage && all.some((m) => m.id === wantedMessage) && !path.some((m) => m.id === wantedMessage)) {
      tried.current = wantedMessage;
      return run(ws.showMessage(id, wantedMessage));
    }
    tried.current = "";
    // Taken out of the address, so choosing the same result again works, and Reload doesn't jump back.
    history.replaceState(null, "", `#/chat/${id}`);
    const el = scroller.current?.querySelector<HTMLElement>(`[data-message="${CSS.escape(wantedMessage)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: "start" });
    el.focus({ preventScroll: true });
    el.animate([{ backgroundColor: "var(--accent-soft)" }, { backgroundColor: "transparent" }], { duration: 1_800, easing: "ease-in" });
  }, [wantedMessage, loaded, path, all, id]);

  const lastAsk = path.findLastIndex((m) => m.role === "user");
  const tokens = useMemo(() => path.reduce((n, m) => n + estimateTokens(m.content), 0), [path]);
  const costs = all.flatMap((m) => (m.usage ? [m.usage.cost] : []));
  const cost = costs.some((c) => c === null) ? null : costs.reduce<number>((n, c) => n + (c ?? 0), 0);
  const attached = running ? NO_FILES : attachedTo(files, chat, path.at(-1)).filter((f) => !chat.removed.includes(f.id));
  let modelBefore: string | undefined;
  /** Everyone who wrote the answer before, so an AI never "takes over" from itself. */
  let namesBefore: string[] = [];
  /** The line's color next to an answer. A split answer has a colored line for each part instead. */
  const colorOf = (m: Message) => (m.parts ? "var(--line)" : aiColor(models?.find((x) => x.id === m.modelId)?.provider, m.modelName));
  const firstAnswer = path.find((m) => m.role === "assistant");
  let thread = firstAnswer ? colorOf(firstAnswer) : "var(--line)";
  const warning = problem || stuck || (modelsFailed && (
    <>The list of models couldn&apos;t be loaded. <button type="button" className="link" onClick={() => void ws.loadModels()}>Load again</button></>
  ));

  return (
    <>
      <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
        <Header>
          <div className="min-w-0 flex-1">
            {project && <a href={`#/project/${project.id}`} className="block min-h-6 w-fit max-w-full truncate px-2 pt-1 text-xs text-accent hover:underline">{project.name}</a>}
            <h1 className="flex min-w-0 font-serif text-lg font-semibold">
              <Menu label={`Chat options for ${chat.title}`} align="start" className="flex min-w-0 max-w-full items-center gap-1 rounded-sm px-2 py-0.5 hover:bg-hover" items={[
                { label: "Rename", icon: Pencil, onSelect: () => setAsking("rename") },
                { label: "Move to a project", icon: FolderInput, disabled: running, onSelect: () => setAsking("move") },
                { label: "See what gets sent", icon: ReceiptText, checked: panelOpen, onSelect: togglePanel },
                null,
                { label: "Hand off to another AI", icon: ArrowRightLeft, onSelect: () => setAsking("handoff") },
                { label: "Paste answer back", icon: ClipboardPaste, disabled: running, onSelect: () => setAsking("paste") },
                { label: "Export as Markdown", icon: Download, disabled: !path.length, onSelect: () => download(`${safeFileName(chat.title)}.md`, exportChatMarkdown(chat, path), "text/markdown") },
                chat.archived ? { label: "Move out of archive", icon: ArchiveRestore, onSelect: () => run(ws.archiveChat(id, false)) } : { label: "Archive", icon: Archive, onSelect: () => { go("/"); run(ws.archiveChat(id, true)); } },
                null,
                { label: "Delete", icon: Trash2, danger: true, onSelect: () => setAsking("delete") },
              ]}><span className="truncate">{chat.title}</span><ChevronDown size={16} aria-hidden className="shrink-0 text-soft" /></Menu>
            </h1>
          </div>
          <IconButton label="Start a new chat" icon={MessageSquarePlus} className="lg:hidden" onClick={() => run(ws.newChat(null).then((c) => go(`/chat/${c.id}`)))} />
        </Header>
        <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-8 pt-6 [mask-image:linear-gradient(to_top,transparent,#000_24px)]" tabIndex={0} role="region" aria-label="Messages"
          onScroll={measure}>
          <div className={`chat-column mx-auto max-w-[50rem] ${loaded && !path.length ? "flex min-h-full flex-col justify-center" : ""}`}>
            {loaded && !path.length && (
              <div className="arrive mx-auto w-full max-w-2xl">
                {models?.length !== 0 && <Braid active={(splitting ? splitting.parts.flatMap((p) => (p.planned.model ? [p.planned.model] : [])) : planned?.ok && draft.trim() ? [planned.model] : models?.filter((m) => m.id === chat.modelId) ?? []).map((m) => aiColor(m.provider, m.name))} />}
                <h2 className="font-serif text-3xl font-semibold tracking-[-0.025em] max-sm:text-[2.125rem]">Ask anything</h2>
                {models?.length === 0 && <p className="mt-2 max-w-xl text-soft">Type a question below, then choose Handoff to ask any AI app.</p>}
                {project && <ProjectKnows id={project.id} scope={scope} />}
              </div>
            )}
            {path.map((m, i) => {
              const switched = m.role === "assistant" && !!modelBefore && !namesBefore.includes(m.modelName ?? "");
              const threadBefore = thread;
              if (m.role === "assistant") { modelBefore = m.modelName; namesBefore = m.parts?.map((p) => p.modelName) ?? [m.modelName ?? ""]; thread = colorOf(m); }
              return <MessageItem key={m.id} message={m} thread={thread} threadBefore={threadBefore} files={m.role === "user" ? attachedNames(files, chat, path[i - 1], m) : ""} versions={versions.get(parentKey(m))} switched={switched} pins={pins} models={models} busy={running}
                last={i === path.length - 1 && i > lastAsk} onRetry={onRetry} onRegenerate={onRegenerate} onEdit={onEdit} onPin={onPin} onBranch={onBranch} onVersion={onVersion} onRetryPart={onRetryPart} />;
            })}
            {ideas.length > 0 && (
              <div className="arrive thread-indent flex flex-wrap gap-2 pb-2" role="group" aria-label="Ideas for your next message">
                {ideas.map((idea) => <button key={idea} type="button" className="chip" onClick={() => { run(ws.setDraft(id, idea)); document.querySelector<HTMLElement>("[aria-label=Message]")?.focus(); }}>{idea}</button>)}
              </div>
            )}
          </div>
        </div>
        <p role="status" className="sr-only">{running ? "The AI is answering." : path.at(-1)?.role === "assistant" ? "The answer has ended." : ""}</p>
        <div className="relative px-2 pb-2 sm:px-4 sm:pb-3">
          {away && (
            <IconButton label="Go to the newest message" icon={ArrowDown} className="arrive absolute bottom-full right-[max(1rem,calc(50%-24rem))] z-10 mb-3 size-10 rounded-full border border-line bg-raised text-ink shadow-md"
              onClick={() => { const el = scroller.current!; el.scrollTop = el.scrollHeight; el.focus({ preventScroll: true }); }} />
          )}
          <Composer value={draft} onChange={(text) => run(ws.setDraft(id, text))} onSend={() => { follow.current = true; void act(splitting ? ws.sendSplit(id, draft, picks) : ws.send(id, draft)); }}
            modelId={chat.modelId} onModel={(modelId) => { setProblem(null); run(ws.setModel(id, modelId)); }} blockedProviders={project?.blockedProviders}
            running={running} onStop={() => ws.stop(id)} onFiles={(files) => act(addFiles(scope, files).then((p) => p || null))}
            tools={<><SkillChip text={draft} value={chat.skill} onOff={() => run(ws.setSkill(id, "off"))} /><StyleChip text={draft} value={chat.style} onOff={() => run(ws.setStyle(id, "off"))} /></>}
            extra={[
              { label: "Choose a skill", icon: Lightbulb, onSelect: () => setAsking("skill") },
              hasStyle ? { label: "Write like me", icon: PenLine, checked: wantsStyle(draft, chat.style), onSelect: () => run(ws.setStyle(id, wantsStyle(draft, chat.style) ? "off" : "on")) } : { label: "Teach it how I write", icon: PenLine, onSelect: () => go("/style") },
            ]}
            onApps={() => setAsking("apps")}
            attached={attached.map((f) => ({ id: f.id, name: f.name, note: draft.trim() ? shareRead(f.id, shown) : undefined }))}
            onDetach={(fileId) => run(chat.projectId ? ws.setChoice(id, fileId, "removed") : ws.deleteFile(scope, fileId))}
            warning={warning} blocked={!!stuck} uses={parts && splitting ? parts : 1} splitBetween={splitting?.parts.flatMap((p) => (p.planned.model ? [p.planned.model.id] : []))}
            above={plan && !running ? <SplitBar plan={plan} on={splitOn} picks={picks} blockedProviders={project?.blockedProviders} onPick={(part, modelId) => setPicks((now) => { const { [part]: _, ...rest } = now; return modelId ? { ...rest, [part]: modelId } : rest; })} /> : null}
            note={!splitting && chat.modelId === AUTO && planned?.ok && draft.trim() ? <>Picked for you: {planned.model.name}. <DemoNote /></> : <DemoNote />} />
        </div>
      </main>
      <SidePanel side="right" label="What gets sent" open={panelOpen} onClose={closePanel}>
        <SendPanel chat={chat} scope={scope} planned={shown} parts={splitting?.parts.map((p) => p.title) ?? []} part={shownPart} onPart={setShownPart} soFar={path.length ? `This chat so far: ${about(tokens)} tokens, ${cost === null ? "cost unknown" : formatCost(cost)}` : null} noAi={models?.length === 0} onClose={togglePanel} />
      </SidePanel>
      {asking === "handoff" && <HandoffDialog chat={chat} onClose={() => setAsking(null)} onPasteBack={running ? undefined : (name) => { setPasteFrom(name); setAsking("paste"); }} />}
      {asking === "skill" && <SkillDialog value={chat.skill} onPick={(skill) => run(ws.setSkill(id, skill))} onClose={() => setAsking(null)} />}
      {asking === "apps" && <AppPicker scope={scope} onClose={() => setAsking(null)} />}
      {asking === "paste" && <PasteDialog chatId={id} aiName={pasteFrom} onClose={() => { setAsking(null); setPasteFrom(""); }} />}
      {asking === "rename" && <AskName title="Rename chat" label="Chat name" initial={chat.title} action="Rename" onClose={() => setAsking(null)} onSave={(name) => run(ws.renameChat(id, name))} />}
      {asking === "move" && <MoveChat chat={chat} onClose={() => setAsking(null)} />}
      {asking === "delete" && <DeleteChat chat={chat} onClose={() => setAsking(null)} />}
    </>
  );
}
