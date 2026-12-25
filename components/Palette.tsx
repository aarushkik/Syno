"use client";
import { ArrowDownToLine, ChartNoAxesColumn, FileSearch, Folder, MessageSquare, MessageSquarePlus, Moon, PenLine, Plug, Settings, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SearchHit } from "@/lib/storage/types";
import { go, run, useWs, ws } from "./hooks";
import { hitPath, Snippet } from "./Snippet";
import { Modal } from "./Modal";
import { arrowKeys } from "./ui";

type Entry = { key: string; group: string; label: string; hint?: ReactNode; icon: LucideIcon; act: () => void };

/** Quick search for everything, opened with Command+K or Ctrl+K. */
export function Palette({ onClose, onBringIn }: { onClose: () => void; onBringIn: () => void }) {
  const chats = useWs((s) => s.chats);
  const projects = useWs((s) => s.projects);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (text: string) => words.every((w) => text.toLowerCase().includes(w));

  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => ws.search(query).then((found) => { if (current) setHits(found); }, () => {}), 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  const dark = () => document.documentElement.dataset.theme === "dark" || (!document.documentElement.dataset.theme && matchMedia("(prefers-color-scheme: dark)").matches);
  const actions: Entry[] = [
    { key: "new", group: "Actions", label: "New chat", icon: MessageSquarePlus, act: () => run(ws.newChat(null).then((c) => go(`/chat/${c.id}`))) },
    { key: "bring", group: "Actions", label: "Bring in from Claude or another AI", icon: ArrowDownToLine, act: onBringIn },
    { key: "theme", group: "Actions", label: "Switch light and dark", icon: Moon, act: () => run(ws.updateSettings({ theme: dark() ? "light" : "dark" })) },
    { key: "connectors", group: "Actions", label: "Open connectors", icon: Plug, act: () => go("/connectors") },
    { key: "style", group: "Actions", label: "Open Write like me", icon: PenLine, act: () => go("/style") },
    { key: "usage", group: "Actions", label: "Open usage", icon: ChartNoAxesColumn, act: () => go("/usage") },
    { key: "settings", group: "Actions", label: "Open settings", icon: Settings, act: () => go("/settings") },
  ];
  const recent = chats.toSorted((a, b) => b.updatedAt - a.updatedAt);
  const titled = recent.filter((c) => matches(c.title));
  const entries: Entry[] = [
    ...actions.filter((a) => matches(a.label)),
    ...titled.slice(0, words.length ? 8 : 5).map((c) => ({ key: c.id, group: "Chats", label: c.title, hint: projects.find((p) => p.id === c.projectId)?.name, icon: MessageSquare, act: () => go(`/chat/${c.id}`) })),
    ...projects.filter((p) => matches(p.name)).slice(0, 5).map((p) => ({ key: p.id, group: "Projects", label: p.name, icon: Folder, act: () => go(`/project/${p.id}`) })),
    ...(words.length ? hits.filter((h) => !titled.some((c) => c.id === h.chatId)).slice(0, 6).flatMap((h) => {
      const chat = chats.find((c) => c.id === h.chatId);
      return chat ? [{ key: `hit-${h.chatId}`, group: "Inside chats", label: chat.title, hint: <Snippet text={h.snippet} found={h.found} />, icon: FileSearch, act: () => go(hitPath(h)) }] : [];
    }) : []),
  ];
  return (
    <Modal title="Go to anything" onClose={onClose}>
      <div ref={list} onKeyDown={arrowKeys(list, "input, [data-entry]")}>
        <input type="search" className="field mt-3" aria-label="Search everything" placeholder="A chat, a project, or something you said" autoFocus value={query} onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); list.current?.querySelector<HTMLElement>("[data-entry]")?.click(); } }} />
        <div className="mt-2 max-h-[50dvh] overflow-y-auto">
          {[...Map.groupBy(entries, (e) => e.group)].map(([group, items]) => (
            <section key={group} aria-label={group}>
              <h3 className="px-2.5 pb-1 pt-3 text-xs font-bold text-soft">{group}</h3>
              {items.map((e) => (
                <button key={e.key} type="button" data-entry className={`flex min-h-10 w-full items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-left text-sm hover:bg-hover focus-visible:bg-hover ${e === entries[0] ? "bg-hover" : ""}`} onClick={() => { onClose(); e.act(); }}>
                  <e.icon size={16} aria-hidden className="shrink-0 text-soft" /><span className="min-w-0 flex-1"><span className="block truncate">{e.label}</span>{e.hint && <span className="block truncate text-xs text-soft">{e.hint}</span>}</span>
                </button>
              ))}
            </section>
          ))}
          {!entries.length && <p className="p-3 text-sm text-soft">Nothing found. Try another word.</p>}
        </div>
      </div>
    </Modal>
  );
}
