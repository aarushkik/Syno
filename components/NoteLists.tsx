"use client";
import type { NoteKind } from "@/lib/packer/types";
import type { Note, Scope } from "@/lib/storage/types";
import { run, useWs, ws } from "./hooks";

const NONE: Note[] = [];
const LISTS: { kind: NoteKind; title: string; name: string; hint: string }[] = [
  { kind: "goal", title: "Goals", name: "goal", hint: "What you want to finish" },
  { kind: "decision", title: "Decisions", name: "decision", hint: "What you already chose" },
  { kind: "todo", title: "To-dos", name: "to-do", hint: "What is left to do" },
];

export function NoteLists({ scope }: { scope: Scope }) {
  const notes = useWs((s) => s.notes[scope]) ?? NONE;
  return (
    <section aria-label="Notes" className="mt-8">
      <h2 className="section-title">Notes</h2>
      <p className="text-sm text-soft">Goals, decisions, and unfinished to-dos go to every model word for word. Checked to-dos stay here.</p>
      {LISTS.map(({ kind, title, name, hint }) => (
        <section key={kind} aria-label={title} className="mt-4">
          <h3 className="text-sm font-semibold">{title}</h3>
          <ul>
            {notes.filter((n) => n.kind === kind).map((note, i) => (
              <li key={note.id} className="mt-1.5 flex items-center gap-2">
                {kind === "todo" && <input type="checkbox" className="size-6 shrink-0 accent-accent" aria-label={`Done: ${note.text}`} checked={note.done} onChange={(e) => run(ws.saveNote({ ...note, done: e.target.checked }))} />}
                <textarea rows={1} aria-label={`${title}, number ${i + 1}`} value={note.text} onChange={(e) => run(ws.saveNote({ ...note, text: e.target.value }))}
                  className={`field min-w-0 resize-none [field-sizing:content] ${note.done ? "text-soft line-through" : ""}`} />
                <button className="link" aria-label={`Delete ${name}: ${note.text}`} onClick={() => run(ws.deleteNote(scope, note.id))}>Delete</button>
              </li>
            ))}
          </ul>
          <form className="mt-1.5 flex gap-2" onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const text = String(new FormData(form).get("text")).trim();
            if (text) run(ws.addNote(scope, kind, text).then(() => form.reset()));
          }}>
            <input name="text" className="field min-w-0" aria-label={`New ${name}`} placeholder={hint} autoComplete="off" />
            <button className="btn shrink-0">Add {name}</button>
          </form>
        </section>
      ))}
    </section>
  );
}
