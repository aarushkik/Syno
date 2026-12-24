"use client";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { createSampleProject } from "@/lib/app/sample";
import { AUTO } from "@/lib/router";
import { planSplit } from "@/lib/split";
import type { Chat } from "@/lib/storage/types";
import { Composer, DemoNote } from "./Composer";
import { go, run, useWs, ws } from "./hooks";
import { Header } from "./Shell";
import { SplitBar } from "./SplitBar";

/** Stands in for the chat that is made when you send, to preview a split. */
const BLANK: Chat = { id: "new", projectId: null, title: "", modelId: AUTO, createdAt: 0, updatedAt: 0, removed: [], forced: [], packState: null, archived: false, choices: {}, skill: "auto", style: "auto", starred: false };
const EXAMPLES = ["Explain black holes simply", "Help me plan my week", "Quiz me on World War 2"];

/** Where everyone starts: one box to type in. */
export function Home({ firstTime }: { firstTime: boolean }) {
  const models = useWs((s) => s.models);
  const preferred = useWs((s) => s.settings.defaultModelId);
  const chats = useWs((s) => s.chats);
  const splitOn = useWs((s) => s.settings.split);
  const [text, setText] = useState("");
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
    go(`/chat/${chat.id}`);
    if (send) await (splitOn && plan ? ws.sendSplit(chat.id, text, picks) : ws.send(chat.id, text));
  };
  return (
    <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
      <Header />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
        <div className="arrive m-auto w-full max-w-2xl py-8">
          <h1 className="text-center text-2xl font-bold">{firstTime ? "Ask anything" : "What are you working on?"}</h1>
          {firstTime && <p className="mt-2 text-center text-lg text-soft">ChatGPT, Claude, and Gemini in one place.</p>}
          <div className="mt-6">
            <Composer value={text} onChange={setText} modelId={modelId} onModel={setPicked} onSend={() => run(start(true))} note={noAi ? null : <DemoNote />} uses={splitOn && parts ? parts : 1} splitBetween={splitOn ? plan?.parts.flatMap((p) => (p.planned.model ? [p.planned.model.id] : [])) : undefined}
              above={plan && <SplitBar plan={plan} on={splitOn} picks={picks} onPick={(part, id) => setPicks((now) => { const { [part]: _, ...rest } = now; return id ? { ...rest, [part]: id } : rest; })} />} />
          </div>
          {noAi && <div className="flex justify-center"><button className="btn" disabled={!text.trim()} onClick={() => run(start(false))}>Start a chat to hand off</button></div>}
          {firstTime ? !text && (
            <>
              <div className="mt-4 flex flex-wrap justify-center gap-2" role="group" aria-label="Examples">
                {EXAMPLES.map((e) => <button key={e} type="button" className="rounded-full border border-line px-3.5 py-1.5 text-sm text-soft hover:border-edge hover:bg-hover hover:text-ink" onClick={() => { setText(e); document.querySelector<HTMLElement>("[aria-label=Message]")?.focus(); }}>{e}</button>)}
              </div>
              <p className="mt-10 text-center text-xs text-soft">Chats are saved only in this browser. With real AIs, your messages go to the companies that run them. <a className="text-accent underline" href="/privacy">Privacy</a> · <button type="button" className="text-accent underline" onClick={() => run(createSampleProject(ws).then((id) => go(`/chat/${id}`)))}>Try the sample project</button></p>
            </>
          ) : recent.length > 0 && !text && (
            <section aria-label="Recent chats" className="mt-8">
              <h2 className="px-1 text-xs font-bold text-soft">Recent</h2>
              <ul className="mt-1">{recent.map((c) => <li key={c.id}><a href={`#/chat/${c.id}`} className="flex min-h-10 items-center rounded-sm px-1 py-1.5 text-sm hover:bg-hover"><span className="truncate">{c.title}</span></a></li>)}</ul>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
