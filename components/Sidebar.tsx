"use client";
import { useEffect, useState } from "react";
import type { Chat, SearchHit } from "@/lib/storage/types";
import { go, run, useWs, ws } from "./hooks";
import { AskName } from "./Modal";

const newChat = (projectId: string | null) => run(ws.createChat(projectId).then((c) => go(`/chat/${c.id}`)));

export function Sidebar({ hash }: { hash: string }) {
  const projects = useWs((s) => s.projects);
  const chats = useWs((s) => s.chats);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [naming, setNaming] = useState(false);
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
  const row = (chat: Chat, snippet?: string) => {
    const here = hash === `#/chat/${chat.id}`;
    return (
      <li key={chat.id}>
        <a href={`#/chat/${chat.id}`} aria-current={here ? "page" : undefined}
          className={`block rounded-md px-3 py-2 ${here ? "bg-page font-semibold shadow-[inset_0_0_0_1px_var(--line)]" : "hover:bg-page"}`}>
          <span className="block truncate">{chat.title}</span>
          {snippet && <span className="block truncate text-sm font-normal text-soft">{snippet}</span>}
        </a>
      </li>
    );
  };
  const found = sorted.flatMap((chat) => {
    const hit = hits.find((h) => h.chatId === chat.id);
    return hit || chat.title.toLowerCase().includes(wanted) ? [row(chat, hit?.snippet)] : [];
  });
  const loose = sorted.filter((c) => !c.projectId);

  return (
    <nav aria-label="Projects and chats" className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 p-3">
        <button className="btn-main w-full" onClick={() => newChat(null)}>New chat</button>
        <input type="search" className="field" placeholder="Search chats" aria-label="Search chats" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        {wanted ? (
          <section aria-label="Search results">
            <p role="status" className="px-3 py-1 text-sm text-soft">{found.length ? `${found.length} found` : `Nothing found for “${query.trim()}”. Try another word.`}</p>
            <ul>{found}</ul>
          </section>
        ) : (
          <>
            <div className="mt-2 flex items-center justify-between"><h2 className="px-3 text-sm font-bold text-soft">Projects</h2><button className="link" onClick={() => setNaming(true)}>New project</button></div>
            {!projects.length && <p className="px-3 py-1 text-sm text-soft">A project shares notes, pins, and files between its chats. Choose New project to make one.</p>}
            {projects.map((project) => (
              <section key={project.id} aria-label={project.name} className="mt-1">
                <div className="flex items-center">
                  <a href={`#/project/${project.id}`} aria-current={hash === `#/project/${project.id}` ? "page" : undefined}
                    className="min-w-0 flex-1 truncate rounded-md px-3 py-2 font-semibold hover:bg-page aria-[current]:bg-page">{project.name}</a>
                  <button className="link" aria-label={`New chat in ${project.name}`} onClick={() => newChat(project.id)}>+ Chat</button>
                </div>
                <ul className="ml-3 border-l border-line pl-1">{sorted.filter((c) => c.projectId === project.id).map((c) => row(c))}</ul>
              </section>
            ))}
            <h2 className="mt-5 px-3 text-sm font-bold text-soft">Chats</h2>
            {loose.length ? <ul className="mt-1">{loose.map((c) => row(c))}</ul> : <p className="px-3 py-1 text-sm text-soft">No chats here yet. Choose New chat.</p>}
          </>
        )}
      </div>
      <div className="flex gap-2 border-t border-line p-3">
        <a className="btn flex-1" href="#/usage">Usage</a>
        <a className="btn flex-1" href="#/settings">Settings</a>
      </div>
      {naming && <AskName title="New project" label="Project name" action="Create project" onClose={() => setNaming(false)}
        onSave={(name) => run(ws.createProject(name).then((p) => go(`/project/${p.id}`)))} />}
    </nav>
  );
}
