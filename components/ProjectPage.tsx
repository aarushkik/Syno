"use client";
import { useEffect, useState } from "react";
import type { Pin } from "@/lib/storage/types";
import { NoteLists } from "./NoteLists";
import { FileList } from "./FileList";
import { go, run, useWs, ws } from "./hooks";
import { Confirm } from "./Modal";

const NONE: Pin[] = [];

export function ProjectPage({ id }: { id: string }) {
  const scope = `project:${id}` as const;
  const project = useWs((s) => s.projects.find((p) => p.id === id))!;
  const pins = useWs((s) => s.pins[scope]) ?? NONE;
  const [deleting, setDeleting] = useState(false);
  useEffect(() => run(ws.openScope(scope)), [scope]);
  return (
    <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto px-4 py-8 outline-none sm:px-10">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold wrap-anywhere">{project.name}</h1>
        <p className="mt-1 text-soft">Every chat in this project shares what's on this page. Nothing here is used anywhere else. Changes save as you type.</p>
        <button className="btn-main mt-4" onClick={() => run(ws.createChat(id).then((c) => go(`/chat/${c.id}`)))}>New chat in this project</button>

        <label className="mt-8 block font-bold">Name
          <input className="field mt-1 font-normal" value={project.name} maxLength={100} onChange={(e) => run(ws.saveProject(id, { name: e.target.value }))} />
        </label>
        <label className="mt-5 block font-bold">Instructions
          <span className="block text-sm font-normal text-soft">Sent word for word with every message.</span>
          <textarea className="field mt-1 min-h-32 font-normal [field-sizing:content]" value={project.instructions} placeholder="For example: explain things simply and show each step." onChange={(e) => run(ws.saveProject(id, { instructions: e.target.value }))} />
        </label>

        <NoteLists scope={scope} />

        <section aria-label="Pins" className="mt-6">
          <h2 className="font-bold">Pins</h2>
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
            <input name="pin" className="field" aria-label="New pin" placeholder="Something every model must remember" autoComplete="off" />
            <button className="btn">Pin</button>
          </form>
        </section>
        <FileList scope={scope} />
        <button className="btn-bad mt-10" onClick={() => setDeleting(true)}>Delete project</button>
      </div>
      {deleting && <Confirm title="Delete this project?" text={`“${project.name}”, all its chats, pins, and files will be gone for good.`} action="Delete project" onClose={() => setDeleting(false)}
        onConfirm={() => { go("/"); run(ws.deleteProject(id)); }} />}
    </main>
  );
}
