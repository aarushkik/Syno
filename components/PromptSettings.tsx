"use client";
import { useState } from "react";
import { STARTERS, type SavedPrompt } from "@/lib/app/prompts";
import { run, useWs, ws } from "./hooks";
import { Modal } from "./Modal";

/** The person's own prompts, on the Settings page. */
export function PromptSettings() {
  const prompts = useWs((s) => s.settings.prompts);
  const [editing, setEditing] = useState<Partial<SavedPrompt> | null>(null);
  return (
    <section aria-label="Prompts" className="py-6">
      <div className="flex items-center justify-between gap-2"><h2 className="section-title">Prompts</h2><button type="button" className="btn" onClick={() => setEditing({})}>Add prompt</button></div>
      <p className="text-sm text-soft">Type / in the message box to use one. Put [brackets] around anything you want to fill in each time.</p>
      <ul className="mt-2">{prompts.map((p) => (
        <li key={p.id} className="flex items-center gap-2 border-b border-line py-2">
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-soft">{p.text}</span></span>
          <button type="button" className="link" aria-label={`Change ${p.name}`} onClick={() => setEditing(p)}>Change</button>
          <button type="button" className="link" aria-label={`Delete ${p.name}`} onClick={() => run(ws.deletePrompt(p.id))}>Delete</button>
        </li>
      ))}</ul>
      <h3 className="kicker mt-6">Built in</h3>
      <ul>{STARTERS.map((p) => (
        <li key={p.id} className="border-b border-line py-2"><span className="block truncate text-sm font-medium">{p.name}</span><span className="block truncate text-xs text-soft">{p.text}</span></li>
      ))}</ul>
      {editing && <PromptDialog prompt={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

export function PromptDialog({ prompt, onClose }: { prompt: Partial<SavedPrompt>; onClose: () => void }) {
  return (
    <Modal title={prompt.id ? "Change prompt" : "Save a prompt"} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const text = String(data.get("text")).replace(/\r\n/g, "\n");
        if (!text.trim()) return;
        run(ws.savePrompt({ ...(prompt.id ? { id: prompt.id } : {}), name: String(data.get("name")), text }));
        onClose();
      }}>
        <label className="mt-3 block text-sm font-medium">Name<input name="name" className="field mt-1 font-normal" defaultValue={prompt.name} maxLength={60} required autoFocus autoComplete="off" /></label>
        <label className="mt-3 block text-sm font-medium">Prompt<textarea name="text" className="field mt-1 h-36 resize-y font-normal" defaultValue={prompt.text} required /></label>
        <div className="mt-4 flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn-main">Save prompt</button></div>
      </form>
    </Modal>
  );
}
