"use client";
import { PenLine } from "lucide-react";
import { useState } from "react";
import { estimateTokens } from "@/lib/packer/tokens";
import { learnStyle, styleNote } from "@/lib/style";
import { about, go, run, useWs, ws } from "./hooks";
import { Page } from "./Shell";

const PROMPTS = ["Write an email to my teacher about a late assignment", "Write a message inviting friends to a movie night", "Write a short post about something I learned this week"];

/** Learns how the person writes from a sample, and lets them read and change what it learned. */
export function StylePage() {
  const style = useWs((s) => s.settings.style);
  const [sample, setSample] = useState(style?.sample ?? "");
  const [note, setNote] = useState("");
  const words = sample.trim() ? sample.trim().split(/\s+/).length : 0;
  const learn = () => {
    const learned = learnStyle(sample);
    if (!learned) return setNote("Paste a bit more, at least 40 words. A few emails or a page of an essay works well.");
    setNote("Learned. Check the list below, and change anything that's wrong.");
    run(ws.updateSettings({ style: { sample, ...learned } }));
  };
  const change = (part: { rules?: string; example?: string }) => { if (style) run(ws.updateSettings({ style: { ...style, ...part } })); };
  const tryIt = (prompt: string) => run(ws.createChat(null).then(async (chat) => { await ws.setDraft(chat.id, prompt); go(`/chat/${chat.id}`); }));

  return (
    <Page title="Write like me">
      <p className="mt-1 text-soft">Paste something you wrote. Syntavi learns your habits, and uses them when you ask a model to write something for you.</p>
      <label className="mt-6 block font-semibold">Your writing
        <span className="block text-sm font-normal text-soft">Emails, messages, or an essay. Use your own words, not something an AI wrote.</span>
        <textarea className="field mt-1.5 h-52 resize-y font-normal" value={sample} onChange={(e) => { setSample(e.target.value); setNote(""); }} placeholder="Paste at least 40 words" />
      </label>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-soft">{words} word{words === 1 ? "" : "s"}. This stays on your device.</p>
        <div className="flex gap-2">
          {style && <button type="button" className="btn-bad" onClick={() => { run(ws.updateSettings({ style: null })); setSample(""); setNote("Forgotten."); }}>Forget my style</button>}
          <button type="button" className="btn-main" disabled={!words} onClick={learn}><PenLine size={16} aria-hidden />{style ? "Learn again" : "Learn my style"}</button>
        </div>
      </div>
      <p role="status" className="mt-2 text-sm empty:hidden">{note}</p>

      {style && (
        <>
          <section aria-label="What it learned" className="arrive mt-8">
            <h2 className="section-title">What it learned</h2>
            <p className="text-sm text-soft">This list and the example are all that gets sent: {about(estimateTokens(styleNote(style)))} tokens, only when you ask for writing.</p>
            <label className="mt-3 block text-sm font-medium">Habits
              <textarea className="field mt-1 font-normal [field-sizing:content]" value={style.rules} onChange={(e) => change({ rules: e.target.value })} />
            </label>
            <label className="mt-3 block text-sm font-medium">Example
              <textarea className="field mt-1 font-normal [field-sizing:content]" value={style.example} onChange={(e) => change({ example: e.target.value })} />
            </label>
          </section>
          <section aria-label="Try it" className="mt-8">
            <h2 className="section-title">Try it</h2>
            <div className="mt-2 flex flex-wrap gap-2">{PROMPTS.map((p) => <button key={p} type="button" className="btn text-left" onClick={() => tryIt(p)}>{p}</button>)}</div>
          </section>
        </>
      )}
    </Page>
  );
}
