"use client";
import { ClipboardPaste, FileJson, Puzzle } from "lucide-react";
import { useRef, useState } from "react";
import { readChats, readPasted, type ImportedChat } from "@/lib/import";
import { go, run, ws } from "./hooks";
import { Modal } from "./Modal";
import { Segmented } from "./ui";

type Way = "paste" | "file" | "button";
const MAX_BYTES = 300_000_000;
const SHOW = 200;

/** Brings a prompt, one chat, or a whole export in from Claude, ChatGPT, and others. */
export function BringIn({ onClose }: { onClose: () => void }) {
  const [way, setWay] = useState<Way>("paste");
  const [text, setText] = useState("");
  const [chats, setChats] = useState<ImportedChat[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const pasted = readPasted(text);

  const usePasted = async () => {
    if (pasted) {
      const [id] = await ws.importChats([{ title: pasted.find((m) => m.role === "user")!.content, from: pasted.find((m) => m.ai)?.ai ?? "Another AI", at: Date.now(), messages: pasted }]);
      onClose();
      return go(`/chat/${id}`);
    }
    const chat = await ws.createChat(null);
    await ws.setDraft(chat.id, text);
    onClose();
    go(`/chat/${chat.id}`);
  };
  const readFile = async (file: File) => {
    setNote("Reading…");
    try {
      if (file.size > MAX_BYTES) throw new Error("This file is too big to open here.");
      const found = readChats(await file.text());
      setChats(found);
      setPicked(new Set(found.length === 1 ? [0] : []));
      setNote("");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "This file couldn't be read.");
    }
  };
  const importPicked = async () => {
    const ids = await ws.importChats(chats!.filter((_, i) => picked.has(i)));
    onClose();
    if (ids[0]) go(`/chat/${ids[0]}`);
  };
  const found = (chats ?? []).map((chat, i) => ({ chat, i })).filter(({ chat }) => chat.title.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Modal title="Bring in from Claude or another AI" onClose={onClose} wide>
      <div className="mt-3"><Segmented label="How" value={way} onChange={setWay} options={[["paste", "Paste"], ["file", "Export file"], ["button", "Browser button"]]} /></div>
      {way === "paste" && (
        <>
          <label className="mt-4 block text-sm font-medium">Paste a prompt, or a whole chat you copied
            <textarea className="field mt-1 h-[34dvh] resize-y font-normal" value={text} onChange={(e) => setText(e.target.value)} placeholder={"Write a study plan…\n\nor\n\nYou said:\n…\nClaude said:\n…"} autoFocus />
          </label>
          <p role="status" className="mt-1 min-h-6 text-sm text-soft">{pasted ? `This is a chat with ${pasted.length} messages. You can continue it here with any model.` : text.trim() ? "This goes in the message box of a new chat. Nothing is sent yet." : ""}</p>
          <div className="mt-2 flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn-main" disabled={!text.trim()} onClick={() => run(usePasted())}><ClipboardPaste size={16} aria-hidden />{pasted ? "Import chat" : "Use as prompt"}</button></div>
        </>
      )}
      {way === "file" && (
        <>
          {!chats && (
            <div className="mt-4 text-sm">
              <p>Bring in your old chats from Claude or ChatGPT:</p>
              <ol className="mt-1 list-decimal space-y-1 pl-5">
                <li>In Claude or ChatGPT, open Settings and find the data export (under Privacy or Data controls).</li>
                <li>Download the file from the email they send, and open the zip.</li>
                <li>Choose <strong>conversations.json</strong> here. It is read on this device and isn&apos;t uploaded.</li>
              </ol>
              <button type="button" className="btn-main mt-4" onClick={() => input.current?.click()}><FileJson size={16} aria-hidden />Choose conversations.json</button>
              <input ref={input} type="file" accept=".json" hidden aria-label="Chat export file" onChange={(e) => { const [file] = e.target.files ?? []; e.target.value = ""; if (file) void readFile(file); }} />
            </div>
          )}
          <p role="status" className="mt-2 text-sm text-bad empty:hidden">{note}</p>
          {chats && (
            <>
              <p className="mt-4 text-sm">Found {chats.length} chat{chats.length === 1 ? "" : "s"}. Pick the ones to bring in.</p>
              {chats.length > 8 && <input type="search" className="field mt-2 py-1.5 text-sm" aria-label="Search found chats" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />}
              <ul className="mt-2 max-h-[38dvh] overflow-y-auto">
                {found.slice(0, SHOW).map(({ chat, i }) => (
                  <li key={i}><label className="flex min-h-10 items-center gap-2.5 border-b border-line px-1 py-1.5 text-sm">
                    <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={picked.has(i)} onChange={(e) => setPicked((now) => { const next = new Set(now); if (e.target.checked) next.add(i); else next.delete(i); return next; })} />
                    <span className="min-w-0 flex-1 truncate">{chat.title}</span><span className="shrink-0 text-xs text-soft">{chat.from}, {chat.messages.length} messages</span>
                  </label></li>
                ))}
              </ul>
              {found.length > SHOW && <p className="mt-1 text-xs text-soft">Showing the first {SHOW}. Search to find others.</p>}
              <div className="mt-3 flex justify-end gap-2"><button type="button" className="btn" onClick={() => setPicked(new Set(found.map((f) => f.i)))}>Pick all</button><button type="button" className="btn-main" disabled={!picked.size} onClick={() => run(importPicked())}>Import {picked.size || ""}</button></div>
            </>
          )}
        </>
      )}
      {way === "button" && (
        <div className="mt-4 text-sm">
          <p>Type a prompt in Claude, click one button, and it opens here. It works in Chrome and Edge, and is free.</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Open <code className="rounded-sm bg-side px-1">chrome://extensions</code> and turn on <strong>Developer mode</strong>.</li>
            <li>Click <strong>Load unpacked</strong> and pick the <strong>extension</strong> folder inside the Syntavi project.</li>
            <li>In Claude, type a prompt and click <strong>Send to Syntavi</strong>, or select text and right-click.</li>
          </ol>
          <p className="mt-3 flex items-start gap-2 text-soft"><Puzzle size={16} aria-hidden className="mt-0.5 shrink-0" />It reads a page only when you click it. Your prompt waits in the message box until you press Send.</p>
          <div className="mt-4 flex justify-end"><button type="button" className="btn-main" onClick={onClose}>Done</button></div>
        </div>
      )}
    </Modal>
  );
}
