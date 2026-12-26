"use client";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { buildHandoff, type HandoffSize } from "@/lib/app/handoff";
import { estimateTokens } from "@/lib/packer/tokens";
import type { Chat } from "@/lib/storage/types";
import { about, ws } from "./hooks";
import { Modal } from "./Modal";

const SIZES: { size: HandoffSize; label: string; help: string }[] = [
  { size: "short", label: "Short", help: "Notes, pins, and the last answer" },
  { size: "medium", label: "Medium", help: "Also recent and matching messages" },
  { size: "full", label: "Full", help: "The whole chat and its files" },
];

/** Plain links to each AI's own site. Nothing from the chat goes in the address. */
const APPS = [
  { name: "ChatGPT", href: "https://chatgpt.com/", color: "green" },
  { name: "Claude", href: "https://claude.ai/new", color: "orange" },
  { name: "Gemini", href: "https://gemini.google.com/app", color: "blue" },
];

/** `onPasteBack` is left out while an answer is arriving, because nothing can be added then. */
export function HandoffDialog({ chat, onClose, onPasteBack }: { chat: Chat; onClose: () => void; onPasteBack?: (aiName: string) => void }) {
  const [opened, setOpened] = useState("");
  const [size, setSize] = useState<HandoffSize>("medium");
  // Made once when the dialog opens, so nothing changes while you read it.
  const [made] = useState(() => {
    const state = ws.get();
    const make = (s: HandoffSize) => buildHandoff(state, chat, s, state.drafts[chat.id] ?? "");
    return { short: make("short"), medium: make("medium"), full: make("full") };
  });
  const [edits, setEdits] = useState<Partial<Record<HandoffSize, string>>>({});
  const [result, setResult] = useState<"copied" | "manual" | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const text = edits[size] ?? made[size].text;
  const { heldBack } = made[size];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult("copied");
    } catch {
      box.current?.focus();
      box.current?.select();
      setResult("manual");
    }
  };
  return (
    <Modal title="Hand off to another AI" onClose={onClose} wide>
      <p className="mt-1">Copy this text and paste it into any AI app, like ChatGPT, Claude, or Gemini. This doesn't use any of your messages here.</p>
      <fieldset className="mt-3 grid grid-cols-3 gap-x-4">
        <legend className="font-bold">How much to include</legend>
        {SIZES.map((s) => (
          <label key={s.size} className="flex min-h-10 items-start gap-2 py-1">
            <input type="radio" name="handoff-size" className="mt-0.5 size-5 shrink-0 accent-accent" checked={size === s.size} onChange={() => { setSize(s.size); setResult(null); }} />
            <span>{s.label}<span className="hidden text-sm text-soft sm:block">{s.help}</span></span>
          </label>
        ))}
      </fieldset>
      <p className="text-sm text-soft sm:hidden">{SIZES.find((s) => s.size === size)!.help}</p>
      <label className="mt-2 block font-bold">Preview. You can change it.
        <textarea ref={box} className="field mt-1 h-[26dvh] resize-y text-sm font-normal sm:h-[34dvh]" spellCheck={false} value={text} onChange={(e) => { setEdits({ ...edits, [size]: e.target.value }); setResult(null); }} />
      </label>
      <p className="mt-1 text-sm text-soft">
        {about(estimateTokens(text)).replace(/^a/, "A")} tokens.
        {heldBack.length > 0 && ` Left out because you blocked ${heldBack.length === 1 ? "it" : "them"} from some models: ${heldBack.join(", ")}.`}
        {edits[size] !== undefined && <button className="link" onClick={() => { const { [size]: _, ...rest } = edits; setEdits(rest); }}>Undo my changes</button>}
      </p>
      <p className="mt-1 text-sm">The company that runs the other AI will see this text. Take out anything private.</p>
      <div className="sticky -bottom-4 -mb-4 mt-3 border-t border-line bg-raised py-3 sm:-bottom-6 sm:-mb-6">
      <p role="status" className="pb-2 font-semibold empty:hidden">
        {result === "copied" && "Copied. Paste it into the other AI, then bring its answer back here."}
        {result === "manual" && "Your browser blocked copying. The text is selected, so press Ctrl+C (or ⌘C on a Mac). On a phone, press and hold the text, then choose Copy."}
      </p>
      {result && (
        <div className="flex flex-wrap gap-2 pb-3 max-sm:grid max-sm:grid-cols-3" role="group" aria-label="Open an AI in a new tab">
          {APPS.map((app) => (
            <a key={app.name} href={app.href} target="_blank" rel="noopener noreferrer" aria-label={`Open ${app.name}`} className="chip gap-2 max-sm:justify-center max-sm:gap-1 max-sm:px-1" onClick={() => setOpened(app.name)}>
              <span aria-hidden className="size-2.5 rounded-full max-sm:hidden" style={{ background: `var(--ai-${app.color})` }} /><span><span className="max-sm:hidden">Open </span>{app.name}</span><ArrowUpRight size={14} aria-hidden className="text-soft" />
            </a>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button className="btn" onClick={onClose}>Close</button>
        <button className={result && onPasteBack ? "btn" : "btn-main"} onClick={() => void copy()}>Copy</button>
        {result && onPasteBack && <button className="btn-main" onClick={() => onPasteBack(opened)}>Paste its answer back</button>}
      </div>
      </div>
    </Modal>
  );
}

const KNOWN = ["ChatGPT", "Claude", "Gemini", "Copilot", "DeepSeek", "Grok", "Mistral", "Perplexity"];

export function PasteDialog({ chatId, aiName = "", onClose }: { chatId: string; aiName?: string; onClose: () => void }) {
  const [problem, setProblem] = useState("");
  const list = useId();
  const answer = useRef<HTMLTextAreaElement>(null);
  // Opening the window puts the cursor in the first box. When the AI is known already, the answer comes next.
  useEffect(() => { if (aiName) answer.current?.focus(); }, [aiName]);
  return (
    <Modal title="Paste answer back" onClose={onClose} wide>
      <p className="mt-1">Save an answer from another AI in this chat. The next model can then read it too.</p>
      <form noValidate onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const get = (name: string) => String(data.get(name) ?? "").replace(/\r\n/g, "\n");
        const failed = await ws.pasteAnswer(chatId, { question: get("question"), answer: get("answer"), aiName: get("ai") }).catch(() => ws.get().storageProblem ?? "The answer wasn't saved. Try again.");
        if (failed) setProblem(failed);
        else onClose();
      }}>
        <label className="mt-3 block font-bold">Which AI wrote it?
          <input name="ai" className="field mt-1 font-normal" list={list} maxLength={60} placeholder="For example: ChatGPT" autoComplete="off" defaultValue={aiName} autoFocus />
        </label>
        <datalist id={list}>{KNOWN.map((name) => <option key={name} value={name} />)}</datalist>
        <label className="mt-3 block font-bold">Its answer
          <textarea ref={answer} name="answer" className="field mt-1 h-[24dvh] resize-y font-normal" placeholder="Paste the answer here" />
        </label>
        <label className="mt-3 block font-bold">What you asked <span className="font-normal text-soft">(optional)</span>
          <textarea name="question" className="field mt-1 resize-y font-normal" rows={2} defaultValue={ws.get().drafts[chatId] ?? ""} />
        </label>
        <p role="alert" className="mt-2 text-bad empty:hidden">{problem}</p>
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-main">Save answer</button>
        </div>
      </form>
    </Modal>
  );
}
