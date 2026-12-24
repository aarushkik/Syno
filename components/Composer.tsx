"use client";
import { ArrowUp, Paperclip, Plug, Square } from "lucide-react";
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { FILE_TYPES, MAX_FILE_BYTES } from "@/lib/app/file-rules";
import { estimateTokens } from "@/lib/packer/tokens";
import type { Scope } from "@/lib/storage/types";
import { about, useWs, ws } from "./hooks";
import { fillPrompt, matchPrompts, STARTERS, type SavedPrompt } from "@/lib/app/prompts";
import { PromptMenu } from "./PromptMenu";
import { ModelPicker } from "./ModelPicker";
import { Menu } from "./ui";

/** Reads one picked file as text. Throws a message to show if it is too big. */
export async function readFile(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is bigger than 1 MB. Split it into smaller files.`);
  return file.text();
}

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
      <input ref={input} type="file" multiple={multiple} hidden aria-label={label} accept={FILE_TYPES.map((t) => `.${t}`).join(",")} onChange={(e) => {
        const picked = [...(e.target.files ?? [])];
        e.target.value = "";
        if (picked.length) onFiles(picked);
      }} />
    </>
  );
}

type Props = {
  value: string; onChange: (text: string) => void; onSend: () => void;
  modelId: string; onModel: (id: string) => void; blockedProviders?: string[];
  running?: boolean; onStop?: () => void;
  onFiles?: (files: File[]) => void;
  onApps?: () => void;
  warning?: ReactNode; blocked?: boolean; note?: ReactNode; tools?: ReactNode; /** Shown at the top of the box. */ above?: ReactNode; /** How many messages sending uses. */ uses?: number;
};

/** The message box. */
export function Composer({ value, onChange, onSend, modelId, onModel, blockedProviders, running, onStop, onFiles, onApps, warning, blocked, note, tools, above, uses = 1 }: Props) {
  const models = useWs((s) => s.models);
  const [over, setOver] = useState(false);
  const noAi = models?.length === 0;
  const canSend = !!value.trim() && !blocked && !!models?.length;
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
    <form className="mx-auto w-full max-w-3xl" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div role="alert" className="text-sm text-bad">{warning && <div className="px-1 pb-2">{warning}</div>}</div>
      {noAi && <p className="px-1 pb-2 text-sm">No AI is connected here. Type your question, use <strong>Handoff</strong> to ask another AI, then <strong>Paste answer back</strong>.</p>}
      <div className={`rounded-lg border bg-raised shadow-float focus-within:border-accent ${over ? "border-accent bg-accent-soft" : "border-line"}`}
        onDragOver={(e) => { if (onFiles && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { if (!onFiles) return; setOver(false); if (e.dataTransfer.files.length) { e.preventDefault(); onFiles([...e.dataTransfer.files]); } }}>
        {prompts && <PromptMenu id={listId} prompts={prompts} active={active} onPick={usePrompt} />}
        {above}
        <textarea ref={box} aria-controls={prompts ? listId : undefined} aria-activedescendant={prompts?.length ? `${listId}-${active}` : undefined} className="block max-h-[40dvh] min-h-14 w-full resize-none bg-transparent px-4 pb-1 pt-3.5 text-base outline-none [field-sizing:content] placeholder:text-soft" placeholder="Write a message, or / for prompts" aria-label="Message" value={value} autoFocus
          onChange={(e) => { setActive(0); onChange(e.target.value); }}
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
          {onFiles && <FileInput onFiles={onFiles}>{(open) => (
            <Menu label="Add file" icon={Paperclip} align="start" items={[
              { label: "Upload a file", icon: Paperclip, onSelect: open },
              ...(onApps ? [{ label: "Add from your apps", icon: Plug, onSelect: onApps }] : []),
            ]} />
          )}</FileInput>}
          {!noAi && uses < 2 && <ModelPicker value={modelId} onPick={onModel} {...(blockedProviders ? { blockedProviders } : {})} />}
          {!noAi && uses < 2 && tools}
          <span className="flex-1" />
          {value && <span className="hidden shrink-0 px-1 text-xs text-soft sm:inline">{about(estimateTokens(value))} tokens</span>}
          {running
            ? <button type="button" aria-label="Stop" title="Stop" className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-bad text-bad hover:bg-bad-soft" onClick={onStop}><Square size={14} fill="currentColor" aria-hidden /></button>
            : <button aria-label="Send" title={uses > 1 ? `Send as ${uses} messages` : "Send"} className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent hover:brightness-110 disabled:bg-hover disabled:text-soft" disabled={!canSend}><ArrowUp size={20} aria-hidden /></button>}
        </div>
      </div>
      <div className="min-h-7 px-1 pt-1.5 text-center text-xs text-soft">{note}</div>
    </form>
  );
}

/** Says when answers are invented, so nobody mistakes the demo for a real AI. */
export function DemoNote() {
  const demo = useWs((s) => s.models?.some((m) => m.provider.startsWith("Demo")) ?? false);
  return demo ? <>Demo: answers are invented, and nothing costs money.</> : <>AI can make mistakes. Check anything important.</>;
}
