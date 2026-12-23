"use client";
import { useState } from "react";
import { download } from "@/lib/app/export";
import type { Settings } from "@/lib/storage/types";
import { go, run, useWs, ws } from "./hooks";
import { ImportButton } from "./ImportButton";
import { Confirm } from "./Modal";

type Choice = "level" | "answerLength" | "theme";
const CHOICES: { key: Choice; title: string; help?: string; options: [Settings[Choice], string, string?][] }[] = [
  { key: "level", title: "Saving level", help: "How much of a long chat goes to the AI. Short chats are always sent whole.", options: [
    ["light", "Light", "Up to about 24,000 tokens. Remembers the most."], ["balanced", "Balanced", "Up to about 12,000 tokens."], ["max", "Max", "Up to about 6,000 tokens. Sends the least."]] },
  { key: "answerLength", title: "Answer length", options: [["short", "Short"], ["normal", "Normal"], ["detailed", "Detailed"]] },
  { key: "theme", title: "Theme", options: [["system", "Same as my device"], ["light", "Light"], ["dark", "Dark"]] },
];

export function SettingsPage() {
  const settings = useWs((s) => s.settings);
  const models = useWs((s) => s.models) ?? [];
  const [deleting, setDeleting] = useState(false);
  const [note, setNote] = useState("");
  return (
    <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto px-4 py-8 outline-none sm:px-10">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold">Settings</h1>
        {models.length > 0 && <label className="mt-6 block text-lg font-bold">Model for new chats
          <select className="field mt-1 text-base font-normal" value={settings.defaultModelId ?? models[0]?.id ?? ""} onChange={(e) => run(ws.updateSettings({ defaultModelId: e.target.value }))}>
            {models.map((m) => <option key={m.id} value={m.id}>{m.name}, {m.provider}</option>)}
          </select>
        </label>}
        {CHOICES.map(({ key, title, help, options }) => (
          <fieldset key={key} className="mt-7">
            <legend className="text-lg font-bold">{title}</legend>
            {help && <p className="text-soft">{help}</p>}
            {options.map(([value, label, detail]) => (
              <label key={value} className="flex min-h-10 items-center gap-3 py-1">
                <input type="radio" name={key} className="size-5 shrink-0 accent-accent" checked={settings[key] === value} onChange={() => run(ws.updateSettings({ [key]: value }))} />
                <span>{label}{detail && <span className="block text-sm text-soft">{detail}</span>}</span>
              </label>
            ))}
          </fieldset>
        ))}
        <h2 className="mt-8 text-lg font-bold">Your data</h2>
        <p className="text-soft">Everything is saved in this browser only. Clearing the browser's site data deletes it. To move to another browser, export here and import there. <a className="text-accent underline" href="/privacy">What is saved, and what is sent</a></p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn" onClick={() => ws.exportAll().then((data) => { download("syntavi-export.json", JSON.stringify(data, null, 2), "application/json"); setNote("Exported."); }, () => setNote("The export didn't work. Reload the page and try again."))}>Export all data</button>
          <ImportButton />
          <button className="btn-bad" onClick={() => setDeleting(true)}>Delete all data</button>
        </div>
        <p role="status" className="mt-2">{note}</p>
      </div>
      {deleting && <Confirm title="Delete everything?" text="All chats, projects, pins, files, usage, and settings in this browser will be gone for good. Export first if you want a copy." action="Delete everything" onClose={() => setDeleting(false)}
        onConfirm={() => ws.deleteAll().then(() => go("/"), () => setNote("Deleting didn't work. Reload the page and try again."))} />}
    </main>
  );
}
