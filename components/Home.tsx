"use client";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { createExample, createSampleProject } from "@/lib/app/sample";
import { aiColor } from "@/lib/models/brands";
import { AUTO } from "@/lib/router";
import { planSplit } from "@/lib/split";
import type { Chat } from "@/lib/storage/types";
import { Braid } from "./Braid";
import { fileProblem } from "@/lib/app/file-rules";
import { readFile } from "@/lib/files/read";
import { Composer, DemoNote } from "./Composer";
import { go, run, useWs, ws } from "./hooks";
import { Header } from "./Shell";
import { SplitBar } from "./SplitBar";

/** Stands in for the chat that is made when you send, to preview a split. */
const BLANK: Chat = { id: "new", projectId: null, title: "", modelId: AUTO, createdAt: 0, updatedAt: 0, removed: [], forced: [], packState: null, archived: false, choices: {}, skill: "auto", style: "auto", starred: false };
const EXAMPLES = [["Black holes", " simply explained", "Explain black holes simply"], ["Three tasks", " at once", "Explain photosynthesis, then write a haiku about it, and make a quiz"]] as const;

type Waiting = { id: string; name: string; text: string };
const TEXT_KEY = "syntavi-start-text";
/** What was typed and attached here but not sent, so a look at Settings doesn't lose it. A reload keeps only the text. */
const unsent = {
  files: [] as Waiting[],
  text: () => { try { return sessionStorage.getItem(TEXT_KEY) ?? ""; } catch { return ""; } },
  keep(text: string) {
    try {
      if (text) sessionStorage.setItem(TEXT_KEY, text);
      else sessionStorage.removeItem(TEXT_KEY);
    } catch {
      // Storage is blocked or full. The text is still in the box.
    }
  },
};

const ROW = "flex min-h-[46px] w-full items-center justify-between gap-4 border-t border-line px-1 py-2 text-left hover:bg-hover";

const START = "inline-flex min-h-9 items-center gap-2 rounded-md border border-line bg-raised px-3 text-sm font-medium max-sm:px-2 max-sm:text-xs enabled:hover:border-edge disabled:opacity-50";

/** Where everyone starts: one box to type in. */
export function Home({ firstTime }: { firstTime: boolean }) {
  const models = useWs((s) => s.models);
  const preferred = useWs((s) => s.settings.defaultModelId);
  const chats = useWs((s) => s.chats);
  const splitOn = useWs((s) => s.settings.split);
  const [text, showText] = useState(unsent.text);
  const [files, showFiles] = useState(unsent.files);
  const setText = (next: string) => { unsent.keep(next); showText(next); };
  // Reading a big file can finish after this page is closed, so the list is kept outside of it.
  const setFiles = (change: (now: Waiting[]) => Waiting[]) => { unsent.files = change(unsent.files); showFiles(unsent.files); };
  const [problem, setProblem] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [picks, setPicks] = useState<Record<number, string>>({});
  const modelId = picked ?? models?.find((m) => m.id === preferred)?.id ?? (models?.length ? AUTO : "");
  const noAi = models?.length === 0;
  const later = useDeferredValue(text);
  const plan = useMemo(() => planSplit(ws.get(), BLANK, later, [], picks), [later, picks]);
  const parts = plan?.parts.length ?? 0;
  useEffect(() => setPicks({}), [parts]);
  const recent = chats.filter((c) => !c.archived).toSorted((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);

  /** Makes the chat first, so the text is saved even if sending fails. */
  const start = async (send: boolean) => {
    const chat = await ws.createChat(null);
    await ws.setModel(chat.id, modelId);
    await ws.setDraft(chat.id, text);
    for (const f of files) await ws.addFile(`chat:${chat.id}`, f.name, f.text);
    // The chat has it all now.
    unsent.keep("");
    unsent.files = [];
    go(`/chat/${chat.id}`);
    if (send) await (splitOn && plan ? ws.sendSplit(chat.id, text, picks) : ws.send(chat.id, text));
  };
  const attach = async (picked: File[]) => {
    const good: Waiting[] = [];
    const problems: string[] = [];
    for (const file of picked) {
      const problem = await readFile(file).then((body) => fileProblem(file.name, body) ?? void good.push({ id: crypto.randomUUID(), name: file.name, text: body }), (e: Error) => e.message);
      if (problem) problems.push(problem);
    }
    setFiles((now) => [...now, ...good]);
    setProblem(problems.join(" "));
  };
  const lit = (splitOn && plan ? plan.parts.flatMap((p) => (p.planned.model ? [p.planned.model] : [])) : models?.filter((m) => m.id === modelId) ?? []).map((m) => aiColor(m.provider, m.name));
  const starts = !noAi && (
    <div className="flex flex-wrap gap-1.5 pt-1.5" role="group" aria-label="Examples">
      {EXAMPLES.map(([name, more, prompt]) => <button key={name} type="button" className={START} disabled={!!text} title={prompt} onClick={() => { setText(prompt); document.querySelector<HTMLElement>("[aria-label=Message]")?.focus(); }}><span>{name}<span className="max-sm:hidden">{more}</span></span></button>)}
      <button type="button" className={START} title="Claude plans a project, ChatGPT runs out partway, and Gemini finishes it" onClick={() => run(createExample(ws).then((id) => go(`/chat/${id}`)))}>
        <span aria-hidden className="flex gap-0.5">{["orange", "green", "blue"].map((c) => <span key={c} className="h-3.5 w-[3px] rounded-full" style={{ background: `var(--ai-${c})` }} />)}</span>See an example
      </button>
    </div>
  );
  return (
    <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
      <Header />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
        <div className="arrive mx-auto w-full max-w-2xl pb-10 pt-2 sm:pt-[5vh]">
          <Braid active={lit} />
          <h1 className="font-serif text-3xl font-semibold tracking-[-0.025em] max-sm:text-[2.125rem]">{firstTime ? "One chat, all your AIs" : "What are you working on?"}</h1>
          {firstTime && <p className="mt-3 max-w-lg text-lg text-soft text-balance">Start with one AI and switch anytime. The next one picks up where the last one stopped.</p>}
          <div className="mt-6">
            <Composer value={text} onChange={setText} modelId={modelId} onModel={setPicked} onSend={() => run(start(true))} tray={starts} onFiles={attach} attached={files} onDetach={(id) => setFiles((now) => now.filter((f) => f.id !== id))} warning={problem} note={noAi ? null : <DemoNote />} uses={splitOn && parts ? parts : 1} splitBetween={splitOn ? plan?.parts.flatMap((p) => (p.planned.model ? [p.planned.model.id] : [])) : undefined}
              above={plan && <SplitBar plan={plan} on={splitOn} picks={picks} onPick={(part, id) => setPicks((now) => { const { [part]: _, ...rest } = now; return id ? { ...rest, [part]: id } : rest; })} />} />
          </div>
          {noAi && <div className="flex justify-center"><button className="btn" disabled={!text.trim()} onClick={() => run(start(false))}>Start a chat to hand off</button></div>}
          {firstTime ? (
            <div className={text ? "invisible" : ""}>
              <p className="mt-5 text-xs text-soft">Chats are saved only in this browser. With real AIs, your messages go to the companies that run them. <a className="text-accent underline" href="/privacy">Privacy</a> · <button type="button" className="text-accent underline" onClick={() => run(createSampleProject(ws).then((id) => go(`/chat/${id}`)))}>Try the sample project</button></p>
            </div>
          ) : recent.length > 0 && (
            <section aria-label="Recent chats" className={`mt-8 ${text ? "invisible" : ""}`}>
              <h2 className="kicker pb-1">Recent</h2>
              <ul>{recent.map((c) => <li key={c.id}><a href={`#/chat/${c.id}`} className={ROW}><span className="truncate">{c.title}</span></a></li>)}</ul>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
