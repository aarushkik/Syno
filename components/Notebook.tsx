"use client";
import { Check, Flag, Pin as PinIcon, X, type LucideIcon } from "lucide-react";
import { useRef, useState, type CSSProperties } from "react";
import { aiColor, brandName } from "@/lib/models/brands";
import type { NoteKind } from "@/lib/packer/types";
import type { Note, Pin, Project } from "@/lib/storage/types";
import { run, useWs, ws } from "./hooks";
import { IconButton } from "./ui";

const NO_NOTES: Note[] = [];
const NO_PINS: Pin[] = [];
type Kind = "pin" | NoteKind;
const KINDS: Record<Kind, { name: string; many: string; hint: string }> = {
  pin: { name: "Remember", many: "Pins", hint: "For example: the test is on Friday" },
  goal: { name: "Goal", many: "Goals", hint: "What do you want to finish?" },
  decision: { name: "Decision", many: "Decisions", hint: "What did you already choose?" },
  todo: { name: "To-do", many: "To-dos", hint: "What is left to do?" },
};
const ICONS: Record<Exclude<Kind, "pin" | "todo">, LucideIcon> = { goal: Flag, decision: Check };
const ORDER = ["goal", "decision", "todo"] as const;

/** What a project knows: one list that goes to every AI, whichever one is asked. */
export function Notebook({ project }: { project: Project }) {
  const scope = `project:${project.id}` as const;
  const notes = useWs((s) => s.notes[scope]) ?? NO_NOTES;
  const pins = useWs((s) => s.pins[scope]) ?? NO_PINS;
  const models = useWs((s) => s.models);
  const [kind, setKind] = useState<Kind>("pin");
  const box = useRef<HTMLInputElement>(null);
  const companies = [...new Set([...(models ?? []).map((m) => m.provider), ...project.blockedProviders])];
  const readers = companies.filter((name) => !project.blockedProviders.includes(name)).map((name) => aiColor(name));
  // The line shows who reads it: one stretch of color for each AI that may.
  const thread = readers.length > 1 ? `linear-gradient(${readers.map((c, i) => `${c} ${(i / readers.length) * 100}% ${((i + 1) / readers.length) * 100}%`).join(", ")})` : readers[0] ?? "var(--line)";
  const row = "group flex min-h-11 items-start gap-2.5 border-b border-line py-1.5";
  const mark = "mt-2 flex size-5 shrink-0 items-center justify-center text-soft";
  const tag = "mt-2 shrink-0 text-xs text-soft max-sm:hidden";

  return (
    <section aria-label="Notebook" className="mt-9">
      <h2 className="section-title">Notebook</h2>
      <p className="text-sm text-soft">Every AI you allow reads this with every message, so you never have to repeat it.</p>
      <div className="notebook mt-3" style={{ "--thread": thread } as CSSProperties}>
        {companies.length > 0 && (
          <fieldset className="mb-2 flex flex-wrap items-center gap-1.5">
            <legend className="sr-only">Who can read this project</legend>
            <span aria-hidden className="mr-1 text-sm text-soft">Who can read it</span>
            {companies.map((name) => {
              const on = !project.blockedProviders.includes(name);
              return (
                <label key={name} title={on ? undefined : `${brandName(name)} can't be used in this project`} className={`relative inline-flex min-h-9 items-center gap-2 rounded-md border px-3 text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${on ? "border-line bg-raised" : "border-dashed border-edge text-soft line-through"}`}>
                  <input type="checkbox" className="absolute inset-0 opacity-0" checked={on} onChange={(e) => run(ws.saveProject(project.id, { blockedProviders: e.target.checked ? project.blockedProviders.filter((x) => x !== name) : [...project.blockedProviders, name] }))} />
                  <span aria-hidden className="size-2.5 rounded-full" style={{ background: on ? aiColor(name) : "transparent", boxShadow: "inset 0 0 0 2px " + (on ? "transparent" : "var(--edge)") }} />
                  {brandName(name)}
                </label>
              );
            })}
          </fieldset>
        )}
        <ul>
          {pins.map((pin) => (
            <li key={pin.id} className={row}>
              <span className={mark}><PinIcon size={16} aria-hidden /></span>
              <p className="min-w-0 flex-1 whitespace-pre-wrap px-1.5 py-1.5 wrap-anywhere"><mark className="box-decoration-clone bg-pin px-1 text-on-pin">{pin.text}</mark></p>
              <span className={tag}>{KINDS.pin.name}</span>
              <IconButton label={`Unpin ${pin.text.slice(0, 60)}`} icon={X} size={16} onClick={() => run(ws.removePin(scope, pin.id))} />
            </li>
          ))}
          {ORDER.flatMap((k) => notes.filter((n) => n.kind === k).map((note, i) => {
            const Icon = k === "todo" ? null : ICONS[k];
            return (
              <li key={note.id} className={row}>
                <span className={mark}>{Icon ? <Icon size={16} aria-hidden /> : <input type="checkbox" className="size-5 accent-accent" aria-label={`Done: ${note.text}`} checked={note.done} onChange={(e) => run(ws.saveNote({ ...note, done: e.target.checked }))} />}</span>
                <textarea rows={1} aria-label={`${KINDS[k].many}, number ${i + 1}`} value={note.text} onChange={(e) => run(ws.saveNote({ ...note, text: e.target.value }))}
                  className={`min-h-9 min-w-0 flex-1 resize-none rounded-sm bg-transparent px-1.5 py-1.5 [field-sizing:content] hover:bg-hover focus:bg-raised ${note.done ? "text-soft line-through" : ""}`} />
                <span className={tag}>{note.done ? "Done, not sent" : KINDS[k].name}</span>
                <IconButton label={`Delete ${KINDS[k].name.toLowerCase()}: ${note.text}`} icon={X} size={16} onClick={() => run(ws.deleteNote(scope, note.id))} />
              </li>
            );
          }))}
        </ul>
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const text = String(new FormData(form).get("text")).trim();
          if (!text) return;
          run((kind === "pin" ? ws.addPinTo(scope, text) : ws.addNote(scope, kind, text)).then(() => { if (box.current) box.current.value = ""; }));
        }}>
          <input ref={box} name="text" className="field min-w-0 flex-1 basis-56" aria-label="Add to the notebook" placeholder={KINDS[kind].hint} autoComplete="off" />
          <select aria-label="Kind" className="field w-auto max-sm:flex-1" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            {(Object.keys(KINDS) as Kind[]).map((k) => <option key={k} value={k}>{KINDS[k].name}</option>)}
          </select>
          <button className="btn shrink-0">Add</button>
        </form>
      </div>
    </section>
  );
}
