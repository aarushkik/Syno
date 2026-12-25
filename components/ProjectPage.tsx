"use client";
import { Archive, ArchiveRestore, Download, Ellipsis, MessageSquarePlus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { download, safeFileName } from "@/lib/app/export";
import type { Pin } from "@/lib/storage/types";
import { FileList } from "./FileList";
import { go, run, useWs, ws } from "./hooks";
import { Confirm } from "./Modal";
import { NoteLists } from "./NoteLists";
import { Page } from "./Shell";
import { Menu } from "./ui";

const NONE: Pin[] = [];

export function ProjectPage({ id }: { id: string }) {
  const scope = `project:${id}` as const;
  const project = useWs((s) => s.projects.find((p) => p.id === id))!;
  const pins = useWs((s) => s.pins[scope]) ?? NONE;
  const chats = useWs((s) => s.chats);
  const models = useWs((s) => s.models) ?? [];
  const [deleting, setDeleting] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => run(ws.openScope(scope)), [scope]);
  const mine = chats.filter((c) => c.projectId === id && !c.archived).toSorted((a, b) => b.updatedAt - a.updatedAt);
  const companies = [...new Set([...models.map((m) => m.provider), ...project.blockedProviders])];

  return (
    <Page title={project.name} actions={
      <Menu label="Project options" icon={Ellipsis} items={[
        { label: "Export project", icon: Download, hint: "To move it to another browser", onSelect: () => { ws.exportProject(id).then((data) => { download(`${safeFileName(project.name)}.syntavi.json`, JSON.stringify(data), "application/json"); setNote("Exported. Look in your downloads. In the other browser, open Settings and choose Import a file."); }, () => setNote("The export didn't work. Reload the page and try again.")); } },
        project.archived ? { label: "Move out of archive", icon: ArchiveRestore, onSelect: () => run(ws.archiveProject(id, false)) } : { label: "Archive project", icon: Archive, onSelect: () => { go("/"); run(ws.archiveProject(id, true)); } },
        null,
        { label: "Delete project", icon: Trash2, danger: true, onSelect: () => setDeleting(true) },
      ]} />
    }>
      <p className="mt-1 text-soft">{project.archived ? "This project is archived. Its chats are hidden from the side list." : "Every chat in this project shares what's on this page. Nothing here is used anywhere else. Changes save as you type."}</p>
      <p role="status" className="mt-2 text-sm empty:hidden">{note}</p>

      <section aria-label="Chats in this project" className="mt-6">
        <div className="flex items-center justify-between gap-2">
          <h2 className="section-title">Chats</h2>
          <button className="btn-main" onClick={() => run(ws.createChat(id).then((c) => go(`/chat/${c.id}`)))}><MessageSquarePlus size={18} aria-hidden />New chat in this project</button>
        </div>
        {mine.length ? (
          <ul className="mt-2">{mine.map((c) => (
            <li key={c.id}><a href={`#/chat/${c.id}`} className="flex min-h-11 items-center justify-between gap-3 border-b border-line px-1 py-2 hover:bg-hover"><span className="truncate">{c.title}</span><span className="shrink-0 text-xs text-soft">{new Date(c.updatedAt).toLocaleDateString()}</span></a></li>
          ))}</ul>
        ) : <p className="mt-1 text-sm text-soft">No chats yet. Start one to use the notes and files below.</p>}
      </section>

      <section aria-label="Basics" className="mt-8 space-y-4">
        <label className="block font-semibold">Name
          <input className="field mt-1 font-normal" value={project.name} maxLength={100} onChange={(e) => run(ws.saveProject(id, { name: e.target.value }))} />
        </label>
        <label className="block font-semibold">Instructions
          <span className="block text-sm font-normal text-soft">Sent word for word with every message.</span>
          <textarea className="field mt-1 min-h-24 font-normal [field-sizing:content]" value={project.instructions} placeholder="For example: explain things simply and show each step." onChange={(e) => run(ws.saveProject(id, { instructions: e.target.value }))} />
        </label>
      </section>

      <NoteLists scope={scope} />

      <section aria-label="Pins" className="mt-8">
        <h2 className="section-title">Pins</h2>
        <p className="text-sm text-soft">Anything else every model must remember.</p>
        <ul>
          {pins.map((pin) => (
            <li key={pin.id} className="flex items-start gap-2 border-b border-line py-2.5">
              <p className="min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere"><mark className="box-decoration-clone bg-pin px-1 text-on-pin">{pin.text}</mark></p>
              <button className="link" aria-label={`Unpin ${pin.text.slice(0, 60)}`} onClick={() => run(ws.removePin(scope, pin.id))}>Unpin</button>
            </li>
          ))}
        </ul>
        <form className="mt-2 flex gap-2" onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const text = String(new FormData(form).get("pin"));
          if (text.trim()) run(ws.addPinTo(scope, text).then(() => form.reset()));
        }}>
          <input name="pin" className="field min-w-0" aria-label="New pin" placeholder="Something every model must remember" autoComplete="off" />
          <button className="btn shrink-0">Pin</button>
        </form>
      </section>

      <FileList scope={scope} />

      {companies.length > 0 && (
        <fieldset className="mt-8">
          <legend className="section-title">Who may read this project</legend>
          <p className="text-sm text-soft">Models from an unchecked company can&apos;t be used in this project, not even by “Pick for me”.</p>
          <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
            {companies.map((name) => (
              <label key={name} className="flex min-h-10 items-center gap-2.5">
                <input type="checkbox" className="size-5 accent-accent" checked={!project.blockedProviders.includes(name)}
                  onChange={(e) => run(ws.saveProject(id, { blockedProviders: e.target.checked ? project.blockedProviders.filter((x) => x !== name) : [...project.blockedProviders, name] }))} />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {deleting && <Confirm title="Delete this project?" text={`“${project.name}”, all its chats, pins, and files will be gone for good. To keep it out of the way instead, archive it.`} action="Delete project" onClose={() => setDeleting(false)}
        onConfirm={() => { go("/"); run(ws.deleteProject(id)); }} />}
    </Page>
  );
}
