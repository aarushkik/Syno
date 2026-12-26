"use client";
import { Archive, ArchiveRestore, Download, Ellipsis, MessageSquarePlus, Pencil, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { download, safeFileName } from "@/lib/app/export";
import { FileList } from "./FileList";
import { go, run, useWs, ws } from "./hooks";
import { AskName, Confirm } from "./Modal";
import { Notebook } from "./Notebook";
import { Page } from "./Shell";
import { Menu } from "./ui";

export function ProjectPage({ id }: { id: string }) {
  const scope = `project:${id}` as const;
  const project = useWs((s) => s.projects.find((p) => p.id === id))!;
  const chats = useWs((s) => s.chats);
  const [deleting, setDeleting] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => run(ws.openScope(scope)), [scope]);
  const mine = chats.filter((c) => c.projectId === id && !c.archived).toSorted((a, b) => b.updatedAt - a.updatedAt);

  return (
    <Page title={project.name} actions={
      <Menu label="Project options" icon={Ellipsis} items={[
        { label: "Rename project", icon: Pencil, onSelect: () => setRenaming(true) },
        { label: "Export project", icon: Download, hint: "To move it to another browser", onSelect: () => { ws.exportProject(id).then((data) => { download(`${safeFileName(project.name)}.syntavi.json`, JSON.stringify(data), "application/json"); setNote("Exported. Look in your downloads. In the other browser, open Settings and choose Import a file."); }, () => setNote("The export didn't work. Reload the page and try again.")); } },
        project.archived ? { label: "Move out of archive", icon: ArchiveRestore, onSelect: () => run(ws.archiveProject(id, false)) } : { label: "Archive project", icon: Archive, onSelect: () => { go("/"); run(ws.archiveProject(id, true)); } },
        null,
        { label: "Delete project", icon: Trash2, danger: true, onSelect: () => setDeleting(true) },
      ]} />
    }>
      <p className="mt-1 text-soft">{project.archived ? "This project is archived. Its chats are hidden from the side list." : "Every chat in this project shares what's on this page."}</p>
      <p role="status" className="mt-2 text-sm empty:hidden">{note}</p>

      <section aria-label="Chats in this project" className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="section-title">Chats</h2>
          <button className="btn-main" onClick={() => run(ws.newChat(id).then((c) => go(`/chat/${c.id}`)))}><MessageSquarePlus size={18} aria-hidden />New chat in this project</button>
        </div>
        {mine.length ? (
          <ul className="mt-2">{mine.map((c) => (
            <li key={c.id}><a href={`#/chat/${c.id}`} className="flex min-h-11 items-center justify-between gap-3 border-b border-line px-1 py-2 hover:bg-hover"><span className="truncate">{c.title}</span><span className="shrink-0 text-xs text-soft">{new Date(c.updatedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span></a></li>
          ))}</ul>
        ) : <p className="mt-1 text-sm text-soft">No chats yet. Start one to use the notebook and files below.</p>}
      </section>

      <Notebook project={project} />

      <FileList scope={scope} />

      <section className="mt-9">
        <label className="section-title block">Instructions
          <span className="block font-sans text-sm font-normal text-soft">How should the AIs answer in this project?</span>
          <textarea className="field mt-2 min-h-20 font-sans text-base font-normal [field-sizing:content]" value={project.instructions} placeholder="For example: explain things simply and show each step." onChange={(e) => run(ws.saveProject(id, { instructions: e.target.value }))} />
        </label>
      </section>
      {renaming && <AskName title="Rename project" label="Project name" initial={project.name} action="Rename" onClose={() => setRenaming(false)} onSave={(name) => run(ws.saveProject(id, { name }))} />}
      {deleting && <Confirm title="Delete this project?" text={`“${project.name}”, all its chats, pins, and files will be gone for good. To keep it out of the way instead, archive it.`} action="Delete project" onClose={() => setDeleting(false)}
        onConfirm={() => { go("/"); run(ws.deleteProject(id)); }} />}
    </Page>
  );
}
