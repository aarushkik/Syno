"use client";
import { Archive, ArchiveRestore, Bug, ChartNoAxesColumn, ChevronRight, Folder, FolderPlus, MessageSquarePlus, PenLine, Pencil, Plug, Plus, Search, Settings, Star, StarOff, Trash2, Ellipsis } from "lucide-react";
import { useEffect, useState } from "react";
import type { Chat, SearchHit } from "@/lib/storage/types";
import { Logo } from "./Logo";
import { DevMenu } from "./DevMenu";
import { go, run, useWs, ws } from "./hooks";
import { AskName, Confirm } from "./Modal";
import { IconButton, Menu } from "./ui";

const newChat = (projectId: string | null) => run(ws.createChat(projectId).then((c) => go(`/chat/${c.id}`)));
const row = "flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-sm px-2.5 py-1.5 text-sm";

export function Sidebar({ hash, devMenu }: { hash: string; devMenu: boolean }) {
  const projects = useWs((s) => s.projects);
  const chats = useWs((s) => s.chats);
  const running = useWs((s) => s.running);
  const demo = useWs((s) => s.models?.some((m) => m.provider.startsWith("Demo")) ?? false);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [dialog, setDialog] = useState<{ kind: "project" | "dev" } | { kind: "rename" | "delete"; chat: Chat } | null>(null);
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
  const chatRow = (chat: Chat, snippet?: string) => {
    const here = hash === `#/chat/${chat.id}`;
    return (
      <li key={chat.id} className={`group flex items-center rounded-sm ${here ? "bg-hover" : "hover:bg-hover"}`}>
        <a href={`#/chat/${chat.id}`} aria-current={here ? "page" : undefined} className={`${row} ${here ? "font-semibold" : ""}`}>
          <span className="min-w-0 flex-1"><span className="block truncate">{chat.title}</span>{snippet && <span className="block truncate text-xs font-normal text-soft">{snippet}</span>}</span>
          {running[chat.id] && <span className="size-2 shrink-0 animate-pulse rounded-full bg-accent" role="img" aria-label="Answering" />}
        </a>
        <Menu label={`Options for ${chat.title}`} icon={Ellipsis} className="icon-btn opacity-0 focus-visible:opacity-100 aria-expanded:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100" items={[
          chat.starred ? { label: "Remove star", icon: StarOff, onSelect: () => run(ws.starChat(chat.id, false)) } : { label: "Star", icon: Star, hint: "Keep it at the top", onSelect: () => run(ws.starChat(chat.id, true)) },
          { label: "Rename", icon: Pencil, onSelect: () => setDialog({ kind: "rename", chat }) },
          chat.archived ? { label: "Move out of archive", icon: ArchiveRestore, onSelect: () => run(ws.archiveChat(chat.id, false)) } : { label: "Archive", icon: Archive, onSelect: () => run(ws.archiveChat(chat.id, true)) },
          null,
          { label: "Delete", icon: Trash2, danger: true, onSelect: () => setDialog({ kind: "delete", chat }) },
        ]} />
      </li>
    );
  };
  const found = sorted.flatMap((chat) => {
    const hit = hits.find((h) => h.chatId === chat.id);
    return hit || chat.title.toLowerCase().includes(wanted) ? [chatRow(chat, hit?.snippet)] : [];
  });
  const open = projects.filter((p) => !p.archived);
  const openIds = new Set(open.map((p) => p.id));
  const starred = sorted.filter((c) => c.starred && !c.archived);
  const loose = sorted.filter((c) => !c.projectId && !c.archived && !c.starred);
  const archivedProjects = projects.filter((p) => p.archived);
  const archivedChats = sorted.filter((c) => c.archived && (!c.projectId || openIds.has(c.projectId)));

  return (
    <nav aria-label="Projects and chats" className="flex min-h-0 flex-1 flex-col lg:w-[17rem]">
      <div className="flex min-h-14 items-center gap-2 px-4">
        <Logo />
        <span className="text-lg font-bold">Syntavi</span>
        {demo && <span className="badge" title="Answers are invented. No real AI is connected.">Demo</span>}
      </div>
      <div className="space-y-2 px-3 pb-2">
        <button className="btn-main w-full" onClick={() => newChat(null)}><MessageSquarePlus size={18} aria-hidden />New chat</button>
        <div className="relative">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-soft" />
          <input type="search" className="field border-line py-1.5 pl-9 text-sm" placeholder="Search chats" aria-label="Search chats" value={query} onChange={(e) => setQuery(e.target.value)} />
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
            {starred.length > 0 && <section aria-label="Starred" className="mt-2"><h2 className="flex items-center gap-1.5 px-2.5 pb-1 text-xs font-bold text-soft"><Star size={12} aria-hidden />Starred</h2><ul>{starred.map((c) => chatRow(c))}</ul></section>}
            <div className="mt-2 flex items-center justify-between"><h2 className="px-2.5 text-xs font-bold text-soft">Projects</h2><IconButton label="New project" icon={FolderPlus} onClick={() => setDialog({ kind: "project" })} /></div>
            {!open.length && <p className="px-2.5 py-1 text-xs text-soft">A project shares notes, pins, and files between its chats. Choose New project to make one.</p>}
            {open.map((project) => {
              const inside = sorted.filter((c) => c.projectId === project.id && !c.archived && !c.starred);
              const shut = closed.includes(project.id);
              const here = hash === `#/project/${project.id}`;
              return (
                <section key={project.id} aria-label={project.name}>
                  <div className={`flex items-center rounded-sm ${here ? "bg-hover" : "hover:bg-hover"}`}>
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
            <h2 className="mt-4 px-2.5 pb-1 text-xs font-bold text-soft">Chats</h2>
            {loose.length ? <ul>{loose.map((c) => chatRow(c))}</ul> : <p className="px-2.5 py-1 text-xs text-soft">No chats here yet. Choose New chat.</p>}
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
      <a className={`${row} mx-2 mb-1 flex-none hover:bg-hover aria-[current]:bg-hover`} aria-current={hash === "#/connectors" ? "page" : undefined} href="#/connectors"><Plug size={18} aria-hidden className="text-soft" />Connectors</a>
      <a className={`${row} mx-2 mb-1 flex-none hover:bg-hover aria-[current]:bg-hover`} aria-current={hash === "#/style" ? "page" : undefined} href="#/style"><PenLine size={18} aria-hidden className="text-soft" />Write like me</a>
      <div className="flex items-center gap-1 border-t border-line p-2">
        <a className={`${row} hover:bg-hover aria-[current]:bg-hover`} aria-current={hash === "#/usage" ? "page" : undefined} href="#/usage"><ChartNoAxesColumn size={18} aria-hidden className="text-soft" />Usage</a>
        <a className={`${row} hover:bg-hover aria-[current]:bg-hover`} aria-current={hash === "#/settings" ? "page" : undefined} href="#/settings"><Settings size={18} aria-hidden className="text-soft" />Settings</a>
        {devMenu && <IconButton label="Test errors" icon={Bug} onClick={() => setDialog({ kind: "dev" })} />}
      </div>
      {dialog?.kind === "project" && <AskName title="New project" label="Project name" action="Create project" onClose={() => setDialog(null)} onSave={(name) => run(ws.createProject(name).then((p) => go(`/project/${p.id}`)))} />}
      {dialog?.kind === "dev" && <DevMenu onClose={() => setDialog(null)} />}
      {dialog?.kind === "rename" && <AskName title="Rename chat" label="Chat name" initial={dialog.chat.title} action="Rename" onClose={() => setDialog(null)} onSave={(name) => run(ws.renameChat(dialog.chat.id, name))} />}
      {dialog?.kind === "delete" && <DeleteChat chat={dialog.chat} onClose={() => setDialog(null)} />}
    </nav>
  );
}

export function DeleteChat({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  return <Confirm title="Delete this chat?" text={`“${chat.title}” and its messages will be gone for good.${chat.projectId ? " The project's pins and files stay." : ""} To keep it out of the way instead, archive it.`} action="Delete chat" onClose={onClose}
    onConfirm={() => { if (location.hash === `#/chat/${chat.id}`) go("/"); run(ws.deleteChat(chat.id)); }} />;
}
