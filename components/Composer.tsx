"use client";
import { ArrowDownToLine, ArrowUp, Bookmark, FileText, Paperclip, Plug, Plus, Square, X } from "lucide-react";
import { use, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DOCUMENT_TYPES, FILE_TYPES } from "@/lib/app/file-rules";
import { readFile } from "@/lib/files/read";
import type { Scope } from "@/lib/storage/types";
import { isDemo } from "@/lib/models/details";
import { useWs, ws } from "./hooks";
import { Shell } from "./Shell";
import { fillPrompt, matchPrompts, STARTERS, type SavedPrompt } from "@/lib/app/prompts";
import { PromptMenu } from "./PromptMenu";
import { aiColor, brandName } from "@/lib/models/brands";
import { AiSwitcher } from "./AiSwitcher";
import { IconButton, Menu, type MenuItem } from "./ui";

/** Adds picked files to a project or chat. Returns the problems, if any. */
export async function addFiles(scope: Scope, files: Iterable<File>): Promise<string> {
  const problems: string[] = [];
  for (const file of files) {
    try {
      await ws.addFile(scope, file.name, await readFile(file));
    } catch (error) {
      problems.push(error instanceof Error ? error.message : `${file.name} couldn't be added.`);
    }
  }
  return problems.join(" ");
}

export function FileInput({ onFiles, multiple = true, label = "Add file", children }: { label?: string; onFiles: (files: File[]) => void; multiple?: boolean; children: (open: () => void) => ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      {children(() => input.current?.click())}
      <input ref={input} type="file" multiple={multiple} hidden aria-label={label} accept={[...DOCUMENT_TYPES, ...FILE_TYPES].map((t) => `.${t}`).join(",")} onChange={(e) => {
        const picked = [...(e.target.files ?? [])];
        e.target.value = "";
        if (picked.length) onFiles(picked);
      }} />
    </>
  );
}

export type Attached = { id: string; name: string; /** Shown when the AI won't get all of it. */ note?: string | undefined };

type Props = {
  value: string; onChange: (text: string) => void; onSend: () => void;
  modelId: string; onModel: (id: string) => void; blockedProviders?: string[];
  running?: boolean; onStop?: () => void;
  /** Finished when the files are ready to send. */ onFiles?: (files: File[]) => Promise<unknown>;
  onApps?: () => void;
  /** Files waiting to go with this message. */ attached?: Attached[]; onDetach?: (id: string) => void;
  warning?: ReactNode; blocked?: boolean; note?: ReactNode; /** Quick starts, under the box. */ tray?: ReactNode; tools?: ReactNode; /** More choices for the + menu. */ extra?: MenuItem[]; /** Shown at the top of the box. */ above?: ReactNode; /** How many messages sending uses. */ uses?: number; splitBetween?: string[] | undefined;
};

/** The message box. */
export function Composer({ value, onChange, onSend, modelId, onModel, blockedProviders, running, onStop, onFiles, onApps, attached = [], onDetach, warning, blocked, note, tray, tools, extra = [], above, uses = 1, splitBetween }: Props) {
  const models = useWs((s) => s.models);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(0);
  // A big PDF takes a moment. Sending waits for it, so a file is never left behind.
  const take = (files: File[]) => {
    if (!onFiles) return;
    setReading((n) => n + files.length);
    void onFiles(files).finally(() => setReading((n) => n - files.length));
  };
  const noAi = models?.length === 0;
  const current = splitBetween?.length ? undefined : models?.find((m) => m.id === modelId);
  const canSend = !!value.trim() && !blocked && !reading && !!models?.length;
  const { bringIn } = use(Shell);
  const mine = useWs((s) => s.settings.prompts);
  const box = useRef<HTMLTextAreaElement>(null);
  const blank = useRef<{ text: string; from: number; to: number } | null>(null);
  const listId = useId();
  const [active, setActive] = useState(0);
  const [closed, setClosed] = useState("");
  const prompts = closed === value ? null : matchPrompts(value, [...mine, ...STARTERS]);
  const usePrompt = (prompt: SavedPrompt) => {
    const { text, from, to } = fillPrompt(prompt.text);
    onChange(text);
    setActive(0);
    blank.current = { text, from, to };
  };
  // Selects the first blank in the same moment the text appears, so nothing typed can land elsewhere.
  useLayoutEffect(() => {
    const next = blank.current;
    if (!next || next.text !== value) return;
    blank.current = null;
    box.current?.focus();
    box.current?.setSelectionRange(next.from, next.to);
  }, [value]);
  const send = () => { if (canSend && !running) onSend(); };
  return (
    <form className="mx-auto w-full max-w-[50rem]" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div role="alert" className="text-sm text-bad">{warning && <div className="px-1 pb-2">{warning}</div>}</div>
      {noAi && <p className="px-1 pb-2 text-sm">No AI is connected here. Type your question, then open the chat's menu to hand it off to another AI and paste the answer back.</p>}
      <div className="rounded-[18px] border border-line bg-side p-1.5 pb-0 shadow-float">
      <div className={`rounded-lg border-[1.5px] bg-raised ${over ? "border-accent bg-accent-soft" : current ? "" : "border-edge focus-within:border-accent"}`} style={current && !over ? { borderColor: aiColor(current.provider, current.name) } : undefined}
        onDragOver={(e) => { if (onFiles && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (!onFiles) return; setOver(false); if (e.dataTransfer.files.length) { e.preventDefault(); take([...e.dataTransfer.files]); } }}>
        {!noAi && <AiSwitcher value={modelId} onPick={onModel} blockedProviders={blockedProviders} splitBetween={splitBetween} />}
        {prompts && <PromptMenu id={listId} prompts={prompts} active={active} onPick={usePrompt} />}
        {above}
        <p role="status" className="px-4 pt-3 text-sm text-soft empty:hidden">{reading > 0 && `Reading ${reading === 1 ? "your file" : `${reading} files`}…`}</p>
        {attached.length > 0 && (
          <ul aria-label="Attached files" className="flex max-h-[20dvh] flex-wrap gap-2 overflow-y-auto px-3 pt-3">
            {attached.map((f) => (
              <li key={f.id} className="flex max-w-full items-center gap-2 rounded-md border border-line bg-side pl-2.5 text-sm">
                <FileText size={16} aria-hidden className="shrink-0 text-accent" />
                <span className="min-w-0 py-1"><span className="block truncate font-medium">{f.name}</span>{f.note && <span className="block text-xs text-soft">{f.note}</span>}</span>
                <IconButton label={`Remove ${f.name}`} icon={X} size={16} className="size-8" onClick={() => onDetach?.(f.id)} />
              </li>
            ))}
          </ul>
        )}
        <textarea ref={box} aria-controls={prompts ? listId : undefined} aria-activedescendant={prompts?.length ? `${listId}-${active}` : undefined} className="block max-h-[40dvh] min-h-14 w-full resize-none bg-transparent px-4 pb-1 pt-3.5 text-[17px] outline-none [field-sizing:content] placeholder:text-soft" placeholder={current ? `Ask ${brandName(current.provider)}` : "Ask anything"} aria-label="Message" value={value} autoFocus
          onChange={(e) => { setActive(0); onChange(e.target.value); }}
          onPaste={(e) => {
            const files = [...e.clipboardData.files];
            // Word and Excel put a picture next to copied text, and then the text is wanted. A Mac puts a copied file's name there instead.
            const text = e.clipboardData.getData("text/plain").trim();
            if (!onFiles || !files.length || (text && !text.split(/[\r\n]+/).every((line) => files.some((f) => f.name === line.trim())))) return;
            e.preventDefault();
            take(files);
          }}
          onKeyDown={(e) => {
            if (prompts && !e.nativeEvent.isComposing) {
              const count = prompts.length;
              if (e.key === "Escape") { e.preventDefault(); return setClosed(value); }
              if (count && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); return setActive((active + (e.key === "ArrowDown" ? 1 : count - 1)) % count); }
              if (count && (e.key === "Enter" || e.key === "Tab") && !e.shiftKey) { e.preventDefault(); return usePrompt(prompts[active]!); }
            }
            // On touch keyboards, Enter makes a new line and the Send button sends.
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia("(pointer: coarse)").matches) return;
            e.preventDefault();
            send();
          }} />
        <div className="flex items-center gap-1 p-2">
          <FileInput onFiles={take}>{(open) => (
            <Menu label="Add" icon={Plus} align="start" items={[
              ...(onFiles ? [{ label: "Upload a file", hint: "PDF, Word, PowerPoint, or text", icon: Paperclip, onSelect: open }] : []),
              ...(onApps ? [{ label: "Add from your apps", icon: Plug, onSelect: onApps }] : []),
              { label: "Use a saved prompt", icon: Bookmark, onSelect: () => { onChange("/"); requestAnimationFrame(() => box.current?.focus()); } },
              { label: "Bring in from Claude", icon: ArrowDownToLine, onSelect: bringIn },
              ...(extra.length ? [null, ...extra] : []),
            ]} />
          )}</FileInput>
          {!noAi && uses < 2 && tools}
          <span className="flex-1" />
          {running
            ? <button type="button" aria-label="Stop" title="Stop" className="inline-flex size-[38px] shrink-0 items-center justify-center rounded-md border border-bad text-bad hover:bg-bad-soft" onClick={onStop}><Square size={14} fill="currentColor" aria-hidden /></button>
            : <button aria-label="Send" title={uses > 1 ? `Send as ${uses} messages` : "Send"} className="inline-flex size-[38px] shrink-0 items-center justify-center rounded-md bg-accent text-on-accent enabled:hover:brightness-110 disabled:bg-hover disabled:text-soft" disabled={!canSend}><ArrowUp size={20} aria-hidden /></button>}
        </div>
      </div>
      {tray}
      <div className="min-h-7 px-1 py-1.5 text-center text-xs text-soft">{note}</div>
      </div>
    </form>
  );
}

/** Says when answers are invented, so nobody mistakes the demo for a real AI. */
export function DemoNote() {
  const demo = useWs((s) => s.models?.some(isDemo) ?? false);
  return demo ? <>Preview: sample answers, not from the real AIs.</> : <>AI can make mistakes. Check anything important.</>;
}
