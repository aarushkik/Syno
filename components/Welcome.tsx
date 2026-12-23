"use client";
import { ImportButton } from "./ImportButton";
import { createSampleProject } from "@/lib/app/sample";
import { go, run, useWs, ws } from "./hooks";

const open = (make: () => Promise<string>) => run(make().then(async (id) => {
  go(`/chat/${id}`);
  await ws.updateSettings({ welcomed: true });
}));

export function Welcome() {
  const noAi = useWs((s) => s.models?.length === 0);
  return (
    <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto px-5 py-10 outline-none sm:px-12 sm:py-16">
      <div className="max-w-2xl">
        <h1 className="text-4xl font-bold leading-tight sm:text-5xl">Switch AI models without starting over</h1>
        <p className="mt-4 text-lg">Syntavi keeps your chat in one place and shows you exactly what each model gets to read. Pin the things <mark className="bg-pin px-1 text-on-pin">every model must remember</mark>.</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button className="btn-main min-h-12 px-5" onClick={() => open(() => createSampleProject(ws))}>Try the sample project</button>
          <button className="btn min-h-12 px-5" onClick={() => open(async () => (await ws.createChat(null)).id)}>Start an empty chat</button>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-soft">Coming from another browser? <ImportButton /></div>
        <h2 className="mt-10 text-lg font-bold">Good to know</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          {noAi ? <li>No AI is connected here. Use Handoff to copy your chat to any AI app, then paste the answer back.</li> : <li>The AI models here are demos. Their answers are made up.</li>}
          <li>Chats are saved only in this browser. Clearing its data deletes them. <a className="text-accent underline" href="/privacy">Read about privacy</a></li>
          <li>With real models, switching models sends your chat to a different company.</li>
        </ul>
      </div>
    </main>
  );
}
