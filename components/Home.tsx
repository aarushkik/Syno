"use client";
import { ArrowDownToLine, ArrowRightLeft, FlaskConical, FolderPlus } from "lucide-react";
import { use, useDeferredValue, useEffect, useMemo, useState } from "react";
import type { Note } from "@/lib/storage/types";
import { createSampleProject } from "@/lib/app/sample";
import { AUTO } from "@/lib/router";
import { planSplit } from "@/lib/split";
import type { Chat } from "@/lib/storage/types";
import { SplitBar } from "./SplitBar";
import { Composer, DemoNote } from "./Composer";
import { go, run, useWs, ws } from "./hooks";
import { AskName } from "./Modal";
import { Header, MessagesLeft, Shell } from "./Shell";

/** Stands in for the chat that is made when you send, to preview a split. */
const BLANK: Chat = { id: "new", projectId: null, title: "", modelId: AUTO, createdAt: 0, updatedAt: 0, removed: [], forced: [], packState: null, archived: false, choices: {}, skill: "auto", style: "auto", starred: false };

export function Home() {
  const { bringIn } = use(Shell);
  const models = useWs((s) => s.models);
  const preferred = useWs((s) => s.settings.defaultModelId);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const modelId = picked ?? (preferred === AUTO || models?.some((m) => m.id === preferred) ? preferred! : models?.[0]?.id ?? "");
  const noAi = models?.length === 0;
  const chats = useWs((s) => s.chats);
  const projects = useWs((s) => s.projects);
  const [todos, setTodos] = useState<Note[]>([]);
  useEffect(() => { ws.loadTodos().then(setTodos, () => {}); }, []);
  const recent = chats.filter((c) => !c.archived).toSorted((a, b) => b.updatedAt - a.updatedAt).slice(0, 3);
  const projectName = (id: string | null) => projects.find((p) => p.id === id)?.name;
  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Up late?" : hour < 12 ? "Good morning." : hour < 18 ? "Good afternoon." : "Good evening.";
  const [picks, setPicks] = useState<Record<number, string>>({});
  const splitOn = useWs((s) => s.settings.split);
  const later = useDeferredValue(text);
  const plan = useMemo(() => planSplit(ws.get(), BLANK, later, [], picks), [later, picks]);
  const parts = plan?.parts.length ?? 0;
  useEffect(() => setPicks({}), [parts]);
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
      <Header><span className="flex-1" /><MessagesLeft /></Header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
        <div className="arrive m-auto w-full max-w-3xl py-8">
          <p className="text-lg text-soft">{greeting}</p>
          <h1 className="mb-5 text-2xl font-bold">What are you working on?</h1>
          <Composer value={text} onChange={setText} modelId={modelId} onModel={setPicked} onSend={() => run(start(true))} note={<DemoNote />} uses={splitOn && parts ? parts : 1}
            above={plan && <SplitBar plan={plan} on={splitOn} picks={picks} onPick={(part, id) => setPicks((now) => { const { [part]: _, ...rest } = now; return id ? { ...rest, [part]: id } : rest; })} />} />
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {noAi && <button className="btn" disabled={!text.trim()} onClick={() => run(start(false))}><ArrowRightLeft size={16} aria-hidden />Start a chat to hand off</button>}
            <button className="btn" onClick={bringIn}><ArrowDownToLine size={16} aria-hidden />Bring in from Claude</button>
            <button className="btn" onClick={() => setNaming(true)}><FolderPlus size={16} aria-hidden />Start a project</button>
            <button className="btn" onClick={() => run(createSampleProject(ws).then((id) => go(`/chat/${id}`)))}><FlaskConical size={16} aria-hidden />Open the sample project</button>
          </div>
          {recent.length + todos.length > 0 && (
            <div className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {recent.length > 0 && (
                <section aria-label="Pick up where you left off">
                  <h2 className="border-b border-line pb-2 text-sm font-semibold">Pick up where you left off</h2>
                  <ul>{recent.map((c) => (
                    <li key={c.id}><a href={`#/chat/${c.id}`} className="flex min-h-11 flex-col justify-center rounded-sm px-1 py-1.5 hover:bg-hover"><span className="truncate text-sm">{c.title}</span>{projectName(c.projectId) && <span className="truncate text-xs text-soft">{projectName(c.projectId)}</span>}</a></li>
                  ))}</ul>
                </section>
              )}
              {todos.length > 0 && (
                <section aria-label="Still to do">
                  <h2 className="border-b border-line pb-2 text-sm font-semibold">Still to do</h2>
                  <ul>{todos.slice(0, 4).map((t) => (
                    <li key={t.id}><label className="flex min-h-11 items-center gap-2.5 px-1 py-1.5 text-sm">
                      <input type="checkbox" className="size-5 shrink-0 accent-accent" onChange={() => run(ws.saveNote({ ...t, done: true }).then(() => setTodos((list) => list.filter((x) => x.id !== t.id))))} />
                      <span className="min-w-0"><span className="line-clamp-2 wrap-anywhere">{t.text}</span><span className="block truncate text-xs text-soft">{projectName(t.scope.slice(8))}</span></span>
                    </label></li>
                  ))}</ul>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
      {naming && <AskName title="New project" label="Project name" action="Create project" onClose={() => setNaming(false)} onSave={(name) => run(ws.createProject(name).then((p) => go(`/project/${p.id}`)))} />}
    </main>
  );
}
