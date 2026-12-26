"use client";
import { Check, Folder, FolderMinus } from "lucide-react";
import type { Chat } from "@/lib/storage/types";
import { run, useWs, ws } from "./hooks";
import { Modal } from "./Modal";

const choice = "flex min-h-11 w-full items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-left hover:bg-hover disabled:opacity-60 disabled:hover:bg-transparent";

/** Puts a chat in a project, or takes it out. */
export function MoveChat({ chat, onClose }: { chat: Chat; onClose: () => void }) {
  const projects = useWs((s) => s.projects).filter((p) => !p.archived || p.id === chat.projectId);
  const move = (to: string | null) => { onClose(); run(ws.moveChat(chat.id, to)); };
  return (
    <Modal title="Move to a project" onClose={onClose}>
      <p className="mt-1 text-sm text-soft">{chat.projectId ? "Pins from this chat go with it. The project's files stay." : "Its pins and files go with it, and every chat in the project can use them."}</p>
      {projects.length > 0 && (
        <ul aria-label="Projects" className="mt-3 max-h-[40dvh] overflow-y-auto">{projects.map((p) => {
          const here = p.id === chat.projectId;
          return <li key={p.id}><button type="button" className={choice} disabled={here} onClick={() => move(p.id)}><Folder size={18} aria-hidden className="shrink-0 text-soft" /><span className="min-w-0 flex-1 truncate">{p.name}</span>{here && <span className="flex items-center gap-1 text-sm text-soft"><Check size={16} aria-hidden />It&apos;s here</span>}</button></li>;
        })}</ul>
      )}
      {chat.projectId && <button type="button" className={`${choice} mt-1 border-t border-line`} onClick={() => move(null)}><FolderMinus size={18} aria-hidden className="shrink-0 text-soft" />Take it out of the project</button>}
      <form className="mt-3 flex gap-2 border-t border-line pt-4" onSubmit={(e) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get("name")).trim();
        if (!name) return;
        onClose();
        run(ws.createProject(name).then((p) => ws.moveChat(chat.id, p.id)));
      }}>
        <input name="name" className="field min-w-0 flex-1" aria-label="New project name" placeholder="New project" maxLength={100} autoComplete="off" />
        <button className="btn">Create and move</button>
      </form>
      <div className="mt-4 flex justify-end"><button type="button" className="btn" onClick={onClose}>Cancel</button></div>
    </Modal>
  );
}
