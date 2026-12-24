"use client";
import { use, useState } from "react";
import { createSampleProject } from "@/lib/app/sample";
import { AUTO } from "@/lib/router";
import type { AnswerLength } from "@/lib/storage/types";
import { go, run, useWs, ws } from "./hooks";
import { ImportButton } from "./ImportButton";
import { Header, MessagesLeft, Shell } from "./Shell";
import { Segmented } from "./ui";

/** The first visit: what this is, two choices, and a start. No account or payment is needed. */
export function Welcome() {
  const { bringIn } = use(Shell);
  const noAi = useWs((s) => s.models?.length === 0);
  const [mode, setMode] = useState<"manual" | "auto">("manual");
  const [length, setLength] = useState<AnswerLength>("normal");
  const open = (make: () => Promise<string>) => run((async () => {
    await ws.updateSettings({ defaultModelId: mode === "auto" ? AUTO : null, answerLength: length });
    go(`/chat/${await make()}`);
    await ws.updateSettings({ welcomed: true });
  })());
  return (
    <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
      <Header><span className="flex-1" /><MessagesLeft /></Header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5">
        <div className="arrive mx-auto max-w-2xl py-10 sm:py-16">
          <h1 className="text-2xl font-bold">Switch AI models without starting over</h1>
          <p className="mt-3 text-lg text-soft">Syntavi keeps your chat in one place and shows exactly what each model gets to read. Pin the things <mark className="bg-pin px-1 text-on-pin">every model must remember</mark>.</p>

          {!noAi && (
            <div className="mt-8 space-y-5">
              <div>
                <p className="mb-1.5 font-semibold">How should the model be chosen?</p>
                <Segmented label="How should the model be chosen?" value={mode} onChange={setMode} options={[["manual", "I pick it"], ["auto", "Auto picks it"]]} />
                <p className="mt-1.5 text-sm text-soft">{mode === "auto" ? "Auto picks a free model for each message and tells you why." : "You pick from a list, and can change at any time."}</p>
              </div>
              <div>
                <p className="mb-1.5 font-semibold">How long should answers be?</p>
                <Segmented label="How long should answers be?" value={length} onChange={setLength} options={[["short", "Short"], ["normal", "Normal"], ["detailed", "Detailed"]]} />
              </div>
            </div>
          )}
          <div className="mt-8 flex flex-wrap gap-2">
            <button className="btn-main" onClick={() => open(() => createSampleProject(ws))}>Try the sample project</button>
            <button className="btn" onClick={() => open(async () => (await ws.createChat(null)).id)}>Start an empty chat</button>
          </div>

          <h2 className="section-title mt-10">Good to know</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm">
            {noAi ? <li>No AI is connected here. Use Handoff to copy your chat to any AI app, then paste the answer back.</li> : <li>The AI models here are demos. Their answers are made up, and nothing costs money.</li>}
            <li>Chats are saved only in this browser. Clearing its data deletes them. <a className="text-accent underline" href="/privacy">Read about privacy</a></li>
            <li>With real models, switching models sends your chat to a different company.</li>
            <li>Paying for an AI app, like ChatGPT Plus, usually doesn&apos;t cover using that AI here. Companies charge separately for that.</li>
          </ul>
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-soft"><button className="btn" onClick={bringIn}>Bring in from Claude</button> <ImportButton /></div>
        </div>
      </div>
    </main>
  );
}
