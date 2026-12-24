"use client";
import { ArrowRightLeft, FlaskConical, FolderPlus } from "lucide-react";
import { useState } from "react";
import { createSampleProject } from "@/lib/app/sample";
import { AUTO } from "@/lib/router";
import { Composer, DemoNote } from "./Composer";
import { go, run, useWs, ws } from "./hooks";
import { AskName } from "./Modal";
import { Header, MessagesLeft } from "./Shell";

export function Home() {
  const models = useWs((s) => s.models);
  const preferred = useWs((s) => s.settings.defaultModelId);
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const modelId = picked ?? (preferred === AUTO || models?.some((m) => m.id === preferred) ? preferred! : models?.[0]?.id ?? "");
  const noAi = models?.length === 0;
  /** Makes the chat first, so the text is saved even if sending fails. */
  const start = async (send: boolean) => {
    const chat = await ws.createChat(null);
    await ws.setModel(chat.id, modelId);
    await ws.setDraft(chat.id, text);
    go(`/chat/${chat.id}`);
    if (send) await ws.send(chat.id, text);
  };
  return (
    <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
      <Header><span className="flex-1" /><MessagesLeft /></Header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4">
        <div className="arrive m-auto w-full max-w-3xl py-8">
          <h1 className="mb-5 text-2xl font-bold">What are you working on?</h1>
          <Composer value={text} onChange={setText} modelId={modelId} onModel={setPicked} onSend={() => run(start(true))} note={<DemoNote />} />
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {noAi && <button className="btn" disabled={!text.trim()} onClick={() => run(start(false))}><ArrowRightLeft size={16} aria-hidden />Start a chat to hand off</button>}
            <button className="btn" onClick={() => setNaming(true)}><FolderPlus size={16} aria-hidden />Start a project</button>
            <button className="btn" onClick={() => run(createSampleProject(ws).then((id) => go(`/chat/${id}`)))}><FlaskConical size={16} aria-hidden />Open the sample project</button>
          </div>
        </div>
      </div>
      {naming && <AskName title="New project" label="Project name" action="Create project" onClose={() => setNaming(false)} onSave={(name) => run(ws.createProject(name).then((p) => go(`/project/${p.id}`)))} />}
    </main>
  );
}
