"use client";
import { useRef, useState } from "react";
import { FILE_TYPES, MAX_FILE_BYTES } from "@/lib/app/file-rules";
import type { PackResult } from "@/lib/packer/types";
import type { Chat, Scope } from "@/lib/storage/types";
import { about, run, useWs, ws } from "./hooks";

/** Reads picked files into a project or chat. Returns the problems, if any. */
export async function addFiles(scope: Scope, files: Iterable<File>): Promise<string> {
  const problems: string[] = [];
  for (const file of files) {
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is bigger than 1 MB. Split it into smaller files.`);
      await ws.addFile(scope, file.name, await file.text());
    } catch (error) {
      problems.push(error instanceof Error ? error.message : `${file.name} couldn't be added.`);
    }
  }
  return problems.join(" ");
}

export function FileButton({ scope, onProblem }: { scope: Scope; onProblem: (text: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="btn" onClick={() => input.current?.click()}>Add file</button>
      <input ref={input} type="file" multiple hidden aria-label="Add file" accept={FILE_TYPES.map((t) => `.${t}`).join(",")} onChange={async (e) => {
        const picked = [...(e.target.files ?? [])];
        e.target.value = "";
        onProblem(await addFiles(scope, picked));
      }} />
    </>
  );
}

type Props = { chat: Chat; scope: Scope; packed: PackResult | null; running: boolean; problem: string | null; onSend: (text: string) => void; onOpenPanel: () => void };

export function Composer({ chat, scope, packed, running, problem, onSend, onOpenPanel }: Props) {
  const draft = useWs((s) => s.drafts[chat.id]) ?? "";
  const models = useWs((s) => s.models);
  const modelsFailed = useWs((s) => s.modelsFailed);
  const [fileProblem, setFileProblem] = useState("");
  const noAi = models?.length === 0;
  const missing = !!models?.length && !models.some((m) => m.id === chat.modelId);
  const blocked = packed && !packed.ok ? packed.problem : null;
  const warning = fileProblem || blocked || problem || (modelsFailed ? "The list of models couldn't be loaded." : missing ? "This chat's model isn't available. Pick another model." : "");
  const canSend = !!draft.trim() && !blocked && !!models?.length && !missing;
  const send = () => { if (canSend && !running) onSend(draft); };
  const share = packed?.limit ? Math.min(100, (packed.sentTokens / packed.limit) * 100) : 0;

  return (
    <form className="border-t border-line px-3 pb-3 pt-2 sm:px-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div className="mx-auto max-w-[44rem]">
        <div role="alert" className="text-bad">{warning && <p className="pb-2">{warning} {modelsFailed && <button type="button" className="link" onClick={() => void ws.loadModels()}>Load again</button>}</p>}</div>
        {noAi && <p className="pb-2">No AI is connected here. Type your question, use <strong>Handoff</strong> to ask another AI, then <strong>Paste answer back</strong>.</p>}
        <textarea className="field max-h-[40dvh] min-h-12 resize-none sm:min-h-20 [field-sizing:content]" placeholder="Write a message" aria-label="Message" value={draft} autoFocus
          onChange={(e) => run(ws.setDraft(chat.id, e.target.value))}
          onKeyDown={(e) => {
            // On touch keyboards, Enter makes a new line and the Send button sends.
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia("(pointer: coarse)").matches) return;
            e.preventDefault();
            send();
          }} />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {!noAi && <select aria-label="Model" className="btn -order-2 min-w-0 flex-1 sm:order-none sm:flex-none" value={chat.modelId} disabled={!models} onChange={(e) => run(ws.setModel(chat.id, e.target.value))}>
            {(missing || !models) && <option value={chat.modelId}>{models ? "Pick a model" : "Loading models"}</option>}
            {models?.map((m) => <option key={m.id} value={m.id}>{m.name}, {m.provider}</option>)}
          </select>}
          <span aria-hidden className="-order-1 h-0 basis-full sm:hidden" />
          <FileButton scope={scope} onProblem={setFileProblem} />
          {!noAi && <button type="button" className="btn lg:hidden" onClick={onOpenPanel} aria-label={`What gets sent: ${about(share)}% full`}>
            What gets sent
            <span aria-hidden className="h-2.5 w-10 overflow-hidden rounded-sm border border-edge"><span className="block h-full bg-accent" style={{ width: `${share}%` }} /></span>
          </button>}
          <span className="hidden flex-1 sm:block" />
          {running
            ? <button type="button" className="btn-bad -order-2 px-5 sm:order-none" onClick={() => ws.stop(chat.id)}>Stop</button>
            : <button className="btn-main -order-2 px-5 sm:order-none" disabled={!canSend}>Send</button>}
        </div>
      </div>
    </form>
  );
}
