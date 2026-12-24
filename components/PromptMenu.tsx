"use client";
import type { SavedPrompt } from "@/lib/app/prompts";

/** The list that opens when a message starts with "/". */
export function PromptMenu({ id, prompts, active, onPick }: { id: string; prompts: SavedPrompt[]; active: number; onPick: (prompt: SavedPrompt) => void }) {
  return (
    <div className="arrive border-b border-line p-1.5">
      <p className="px-2.5 pb-1 pt-1 text-xs font-bold text-soft">Prompts</p>
      {prompts.length ? (
        <ul id={id} role="listbox" aria-label="Prompts" className="max-h-[32dvh] overflow-y-auto">
          {prompts.map((p, i) => (
            <li key={p.id} id={`${id}-${i}`} role="option" aria-selected={i === active} ref={i === active ? (el) => { void el?.scrollIntoView({ block: "nearest" }); } : undefined}
              className={`cursor-pointer rounded-sm px-2.5 py-1.5 text-sm ${i === active ? "bg-hover" : "hover:bg-hover"}`} onMouseDown={(e) => { e.preventDefault(); onPick(p); }}>
              <span className="font-medium">{p.name}</span><span className="block truncate text-xs text-soft">{p.text}</span>
            </li>
          ))}
        </ul>
      ) : <p className="px-2.5 py-1.5 text-sm text-soft">No prompt matches. Add your own in Settings.</p>}
    </div>
  );
}
