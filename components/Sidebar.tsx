"use client";
import { Archive, ArchiveRestore, Bug, ChartNoAxesColumn, ChevronRight, Folder, FolderInput, FolderPlus, MessageSquarePlus, PenLine, Pencil, Plug, Plus, Search, Settings, Star, StarOff, Trash2, Ellipsis } from "lucide-react";
import { use, useEffect, useState } from "react";
import { chatGroups } from "@/lib/app/chat-groups";
import type { Chat, SearchHit } from "@/lib/storage/types";
import { searchWords } from "@/lib/app/search";
import { hitPath, Snippet } from "./Snippet";
import { Logo } from "./Logo";
import { MessagesLeft, Shell } from "./Shell";
import { DevMenu } from "./DevMenu";
import { isDemo } from "@/lib/models/details";
import { go, run, useWs, ws } from "./hooks";
import { AskName, Confirm } from "./Modal";
import { MoveChat } from "./MoveChat";
import { IconButton, Menu } from "./ui";

const newChat = (projectId: string | null) => run(ws.newChat(projectId).then((c) => go(`/chat/${c.id}`)));
const row = "flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm";

export function Sidebar({ hash, devMenu }: { hash: string; devMenu: boolean }) {
  const { find } = use(Shell);
  const projects = useWs((s) => s.projects);
  const chats = useWs((s) => s.chats);
  const running = useWs((s) => s.running);
  const demo = useWs((s) => s.models?.some(isDemo) ?? false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [dialog, setDialog] = useState<{ kind: "project" | "dev" } | { kind: "rename" | "delete" | "move"; chat: Chat } | null>(null);
  const [closed, setClosed] = useState<string[]>([]);
  const wanted = query.trim().toLowerCase();

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => {
      ws.search(wanted).then((found) => { if (current) setHits(found); }, () => {});
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [wanted]);

  const sorted = chats.toSorted((a, b) => b.updatedAt - a.updatedAt);
  const chatRow = (chat: Chat, hit?: SearchHit) => {
    const here = hash.split("?")[0] === `#/chat/${chat.id}`;
    return (
      <li key={chat.id} className={`group flex items-center rounded-sm ${here ? "here bg-hover" : "hover:bg-hover"}`}>
        <a href={`#${hit ? hitPath(hit) : `/chat/${chat.id}`}`} title={chat.title} aria-current={here ? "page" : undefined} className={`${row} ${here ? "font-semibold" : ""}`}>
          <span className="min-w-0 flex-1"><span className="block truncate">{chat.title}</span>{hit?.snippet && <span className="line-clamp-2 text-xs font-normal text-soft"><Snippet text={hit.snippet} found={hit.found} /></span>}</span>
          {running[chat.id] && <span className="size-2 shrink-0 animate-pulse rounded-full bg-accent" role="img" aria-label="Answering" />}
        </a>
        <Menu label={`Options for ${chat.title}`} icon={Ellipsis} className="icon-btn opacity-0 focus-visible:opacity-100 aria-expanded:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100" items={[
          chat.starred ? { label: "Remove star", icon: StarOff, onSelect: () => run(ws.starChat(chat.id, false)) } : { label: "Star", icon: Star, hint: "Keep it at the top", onSelect: () => run(ws.starChat(chat.id, true)) },
          { label: "Rename", icon: Pencil, onSelect: () => setDialog({ kind: "rename", chat }) },
          { label: "Move to a project", icon: FolderInput, disabled: !!running[chat.id], onSelect: () => setDialog({ kind: "move", chat }) },
          chat.archived ? { label: "Move out of archive", icon: ArchiveRestore, onSelect: () => run(ws.archiveChat(chat.id, false)) } : { label: "Archive", icon: Archive, onSelect: () => run(ws.archiveChat(chat.id, true)) },
          null,
          { label: "Delete", icon: Trash2, danger: true, onSelect: () => setDialog({ kind: "delete", chat }) },
        ]} />
      </li>
    );
  };
  // Titles match at once. The rest arrives a moment later, best first.
  const words = searchWords(wanted);
  const titled = words.length ? sorted.filter((c) => words.every((w) => c.title.toLowerCase().includes(w)) && !hits.some((h) => h.chatId === c.id)) : [];
  const found = [...titled.map((c) => chatRow(c)), ...hits.flatMap((hit) => { const chat = chats.find((c) => c.id === hit.chatId); return chat ? [chatRow(chat, hit)] : []; })];
  const open = projects.filter((p) => !p.archived);
  const openIds = new Set(open.map((p) => p.id));
  const starred = sorted.filter((c) => c.starred && !c.archived);
  const loose = sorted.filter((c) => !c.projectId && !c.archived && !c.starred);
  const archivedProjects = projects.filter((p) => p.archived);
  const archivedChats = sorted.filter((c) => c.archived && (!c.projectId || openIds.has(c.projectId)));

  return (
    <>
    <nav aria-label="Projects and chats" className="spine flex min-h-0 flex-1 flex-col lg:w-[17rem]">
      <div className="flex min-h-16 items-center gap-2.5 px-[18px] pt-1">
        <Logo />
        <span className="font-serif text-[22px] font-bold tracking-[-0.01em]">Syntavi</span>
        {demo && <span className="badge" title="Answers are samples. No real AI is connected yet.">Preview</span>}
      </div>
      <div className="space-y-2 px-3 pb-2">
        <button className="btn w-full justify-start px-3 font-semibold" onClick={() => newChat(null)}><MessageSquarePlus size={18} aria-hidden />New chat</button>
        <div className="relative">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
          <input type="search" className="field border-line bg-transparent py-1.5 pl-9 text-sm" placeholder="Search chats" aria-label="Search chats" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {wanted ? (
          <section aria-label="Search results">
            <p role="status" className="px-2.5 py-1 text-xs text-soft">{found.length ? `${found.length} found` : `Nothing found for “${query.trim()}”. Try another word.`}</p>
            <ul>{found}</ul>
          </section>
        ) : (
          <>
            {starred.length > 0 && <section aria-label="Starred" className="mt-2"><h2 className="kicker flex items-center gap-1.5 px-2.5 pb-1"><Star size={12} aria-hidden />Starred</h2><ul>{starred.map((c) => chatRow(c))}</ul></section>}
            <div className="mt-2 flex items-center justify-between"><h2 className="kicker px-2.5">Projects</h2><IconButton label="New project" icon={FolderPlus} onClick={() => setDialog({ kind: "project" })} /></div>
            {open.map((project) => {
              const inside = sorted.filter((c) => c.projectId === project.id && !c.archived && !c.starred);
              const shut = closed.includes(project.id);
              const here = hash === `#/project/${project.id}`;
              return (
                <section key={project.id} aria-label={project.name}>
                  <div className={`flex items-center rounded-sm ${here ? "here bg-hover" : "hover:bg-hover"}`}>
                    <button type="button" className="icon-btn w-7" aria-label={shut ? `Show chats in ${project.name}` : `Hide chats in ${project.name}`} aria-expanded={!shut} onClick={() => setClosed(shut ? closed.filter((x) => x !== project.id) : [...closed, project.id])}>
                      <ChevronRight size={16} aria-hidden className={`transition-transform ${shut ? "" : "rotate-90"}`} />
                    </button>
                    <a href={`#/project/${project.id}`} aria-current={here ? "page" : undefined} className={`${row} pl-1 font-medium`}><Folder size={16} aria-hidden className="shrink-0 text-soft" /><span className="truncate">{project.name}</span></a>
                    <IconButton label={`New chat in ${project.name}`} icon={Plus} onClick={() => newChat(project.id)} />
                  </div>
                  {!shut && <ul className="ml-3.5 border-l border-line pl-2">{inside.map((c) => chatRow(c))}</ul>}
                </section>
              );
            })}
            {(loose.length > 0 || !sorted.length) && <h2 className="kicker mt-5 px-2.5 pb-1">Chats</h2>}
            {loose.length ? chatGroups(loose).map((g) => (
              <section key={g.title} aria-label={g.title} className="mb-2"><h3 className="px-2.5 py-0.5 text-xs text-soft">{g.title}</h3><ul>{g.chats.map((c) => chatRow(c))}</ul></section>
            )) : !sorted.length && <p className="px-2.5 py-1 text-xs text-soft">Your chats show up here.</p>}
            {archivedProjects.length + archivedChats.length > 0 && (
              <details className="mt-4">
                <summary className="px-2.5 py-1 text-xs font-bold text-soft">Archived ({archivedProjects.length + archivedChats.length})</summary>
                <ul>
                  {archivedProjects.map((p) => <li key={p.id}><a href={`#/project/${p.id}`} className={`${row} hover:bg-hover`}><Folder size={16} aria-hidden className="text-soft" /><span className="truncate">{p.name}</span></a></li>)}
                  {archivedChats.map((c) => chatRow(c))}
                </ul>
              </details>
            )}
          </>
        )}
      </div>
      <div className="border-t border-line p-2">
        <MessagesLeft />
        <div className="mt-1 flex items-center">
        <Menu label="More" align="start" className={`${row} hover:bg-hover`} items={[
          { label: "Go to anything", icon: Search, hint: "Command+K or Ctrl+K", onSelect: find },
          { label: "Connectors", icon: Plug, onSelect: () => go("/connectors") },
          { label: "Write like me", icon: PenLine, onSelect: () => go("/style") },
          { label: "Usage", icon: ChartNoAxesColumn, onSelect: () => go("/usage") },
          ...(devMenu ? [null, { label: "Test errors", icon: Bug, onSelect: () => setDialog({ kind: "dev" }) }] : []),
        ]}><Ellipsis size={18} aria-hidden className="text-soft" />More</Menu>
          <a href="#/settings" aria-label="Settings" title="Settings" aria-current={hash.startsWith("#/settings") ? "page" : undefined} className="icon-btn aria-[current]:bg-hover"><Settings size={18} aria-hidden /></a>
        </div>
      </div>
    </nav>
      {/* Outside the list, so they use the page's colors. */}
      {dialog?.kind === "project" && <AskName title="New project" label="Project name" action="Create project" onClose={() => setDialog(null)} onSave={(name) => run(ws.createProject(name).then((p) => go(`/project/${p.id}`)))} />}
      {dialog?.kind === "dev" && <DevMenu onClose={() => setDialog(null)} />}
      {dialog?.kind === "rename" && <AskName title="Rename chat" label="Chat name" initial={dialog.chat.title} action="Rename" onClose={() => setDialog(null)} onSave={(name) => run(ws.renameChat(dialog.chat.id, name))} />}
      {dialog?.kind === "move" && <MoveChat chat={dialog.chat} onClose={() => setDialog(null)} />}
      {dialog?.kind === "delete" && <DeleteChat chat={dialog.chat} onClose={() => setDialog(null)} />}
    </>
  );
}

export function DeleteChat({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  return <Confirm title="Delete this chat?" text={`“${chat.title}” and its messages will be gone for good.${chat.projectId ? " The project's pins and files stay." : ""} To keep it out of the way instead, archive it.`} action="Delete chat" onClose={onClose}
    onConfirm={() => { if (location.hash === `#/chat/${chat.id}`) go("/"); run(ws.deleteChat(chat.id)); }} />;
}
