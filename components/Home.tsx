"use client";
import { ArrowRight } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { createExample, createSampleProject } from "@/lib/app/sample";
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
const EXAMPLES = ["Explain black holes simply", "Explain photosynthesis, then write a haiku about it, and make a quiz"];

/** Where everyone starts: one box to type in. */
export function Home({ firstTime }: { firstTime: boolean }) {
  const models = useWs((s) => s.models);
  const preferred = useWs((s) => s.settings.defaultModelId);
  const chats = useWs((s) => s.chats);
  const splitOn = useWs((s) => s.settings.split);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<{ id: string; name: string; text: string }[]>([]);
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
    go(`/chat/${chat.id}`);
    if (send) await (splitOn && plan ? ws.sendSplit(chat.id, text, picks) : ws.send(chat.id, text));
  };
  const attach = async (picked: File[]) => {
    const good: typeof files = [];
    const problems: string[] = [];
    for (const file of picked) {
      const problem = await readFile(file).then((body) => fileProblem(file.name, body) ?? void good.push({ id: crypto.randomUUID(), name: file.name, text: body }), (e: Error) => e.message);
      if (problem) problems.push(problem);
    }
    setFiles((now) => [...now, ...good]);
    setProblem(problems.join(" "));
  };
  const example = !noAi && (
    <button type="button" className="mx-auto mt-6 flex max-w-lg items-center gap-3 rounded-lg px-4 py-2.5 text-left text-sm hover:bg-hover" onClick={() => run(createExample(ws).then((id) => go(`/chat/${id}`)))}>
      <span aria-hidden className="h-10 w-[3px] shrink-0 rounded-full" style={{ background: "linear-gradient(var(--ai-orange), var(--ai-green), var(--ai-blue))" }} />
      <span className="min-w-0"><span className="block font-semibold">See an example</span><span className="text-soft">Claude plans a project, ChatGPT runs out partway, and Gemini finishes it.</span></span>
      <ArrowRight size={18} aria-hidden className="shrink-0 text-accent" />
    </button>
  );
  return (
    <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
      <Header />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
        <div className="arrive m-auto w-full max-w-2xl py-8">
          <Braid />
          <h1 className="text-center text-2xl font-bold">{firstTime ? "One chat, all your AIs" : "What are you working on?"}</h1>
          {firstTime && <p className="mx-auto mt-2 max-w-md text-center text-lg text-soft text-balance">Start with one AI and switch anytime. The next one picks up where the last one stopped.</p>}
          <div className="mt-6">
            <Composer value={text} onChange={setText} modelId={modelId} onModel={setPicked} onSend={() => run(start(true))} onFiles={attach} attached={files} onDetach={(id) => setFiles((now) => now.filter((f) => f.id !== id))} warning={problem} note={noAi ? null : <DemoNote />} uses={splitOn && parts ? parts : 1} splitBetween={splitOn ? plan?.parts.flatMap((p) => (p.planned.model ? [p.planned.model.id] : [])) : undefined}
              above={plan && <SplitBar plan={plan} on={splitOn} picks={picks} onPick={(part, id) => setPicks((now) => { const { [part]: _, ...rest } = now; return id ? { ...rest, [part]: id } : rest; })} />} />
          </div>
          {noAi && <div className="flex justify-center"><button className="btn" disabled={!text.trim()} onClick={() => run(start(false))}>Start a chat to hand off</button></div>}
          {firstTime ? !text && (
            <>
              <div className="mt-4 flex flex-wrap justify-center gap-2" role="group" aria-label="Examples">
                {EXAMPLES.map((e) => <button key={e} type="button" className="rounded-full border border-line px-3.5 py-1.5 text-sm text-soft hover:border-edge hover:bg-hover hover:text-ink" onClick={() => { setText(e); document.querySelector<HTMLElement>("[aria-label=Message]")?.focus(); }}>{e}</button>)}
              </div>
              {example}
              <p className="mt-8 text-center text-xs text-soft">Chats are saved only in this browser. With real AIs, your messages go to the companies that run them. <a className="text-accent underline" href="/privacy">Privacy</a> · <button type="button" className="text-accent underline" onClick={() => run(createSampleProject(ws).then((id) => go(`/chat/${id}`)))}>Try the sample project</button></p>
            </>
          ) : recent.length > 0 && !text && (
            <section aria-label="Recent chats" className="mt-8">
              <h2 className="px-1 text-xs font-bold text-soft">Recent</h2>
              <ul className="mt-1">{recent.map((c) => <li key={c.id}><a href={`#/chat/${c.id}`} className="flex min-h-10 items-center rounded-sm px-1 py-1.5 text-sm hover:bg-hover"><span className="truncate">{c.title}</span></a></li>)}</ul>
              {example}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
