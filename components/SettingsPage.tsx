"use client";
import { use, useEffect, useState } from "react";
import { download } from "@/lib/app/export";
import { brandName } from "@/lib/models/brands";
import { AUTO } from "@/lib/router";
import { AiDot } from "./AiSwitcher";
import { fileSize } from "./FileList";
import { go, run, useWs, ws } from "./hooks";
import { ImportButton } from "./ImportButton";
import { Confirm } from "./Modal";
import { PromptSettings } from "./PromptSettings";
import { ModelPicker } from "./ModelPicker";
import { Page, Shell } from "./Shell";
import { Segmented, Toggle } from "./ui";

const TABS = [["general", "General"], ["ais", "AIs"], ["saving", "Saving"], ["prompts", "Prompts"], ["data", "Data"]] as const;
const LEVEL_HELP = { light: "Up to about 24,000 tokens per message. Remembers the most.", balanced: "Up to about 12,000 tokens per message.", max: "Up to about 6,000 tokens per message. Sends the least." };
const PREFERENCE_HELP = { economy: "Uses the lightest model that can do the job.", balanced: "Stronger models for harder tasks, lighter ones for easy tasks.", quality: "Leans toward the strongest allowed model." };

/** One short tab at a time. Each has its own address, so other pages can link to the right one. */
export function SettingsPage({ section }: { section: string | undefined }) {
  const tab = TABS.find(([id]) => id === section)?.[0] ?? "general";
  const { bringIn } = use(Shell);
  const settings = useWs((s) => s.settings);
  const models = useWs((s) => s.models) ?? [];
  const status = useWs((s) => s.status);
  const [deleting, setDeleting] = useState(false);
  const [note, setNote] = useState("");
  const [storage, setStorage] = useState<{ used: number; room: number } | null>(null);
  useEffect(() => {
    navigator.storage?.estimate?.().then(({ usage, quota }) => { if (usage !== undefined && quota) setStorage({ used: usage, room: quota }); }, () => {});
  }, []);
  const change = (...args: Parameters<typeof ws.updateSettings>) => run(ws.updateSettings(...args));
  const providers = [...new Set(models.map((m) => m.provider))];

  return (
    <Page title="Settings">
      <nav aria-label="Settings sections" className="sticky top-0 z-10 mt-5 flex flex-wrap gap-x-1 border-b border-line bg-page">
        {TABS.map(([id, name]) => <a key={id} href={`#/settings/${id}`} aria-current={tab === id ? "page" : undefined} className={`-mb-px flex min-h-11 items-center border-b-[3px] px-3 text-sm max-sm:px-2 ${tab === id ? "border-accent font-semibold" : "border-transparent text-soft hover:text-ink"}`}>{name}</a>)}
      </nav>
      {tab === "general" && (
        <section aria-label="General" className="py-6">
        <h2 className="section-title mb-3">Look</h2>
        <Segmented label="Theme" value={settings.theme} onChange={(theme) => change({ theme })} options={[["system", "Same as my device"], ["light", "Light"], ["dark", "Dark"]]} />
        <div className="mt-3"><Toggle label="Holiday look" help="A Santa hat and light snow, from December 1 to January 1." checked={settings.festive} onChange={(festive) => change({ festive })} /></div>
        <h2 className="section-title mt-8">Answer length</h2>
        <p className="text-sm text-soft">How long answers should be, for every AI.</p>
        <div className="mt-1.5"><Segmented label="Answer length" value={settings.answerLength} onChange={(answerLength) => change({ answerLength })} options={[["short", "Short"], ["normal", "Normal"], ["detailed", "Detailed"]]} /></div>
        </section>
      )}
      {tab === "ais" && (
        <section aria-label="AIs" className="py-6">
        <h2 className="section-title">Who answers</h2>
        {models.length > 0 ? (
          <>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="font-medium">AI for new chats</span><ModelPicker value={models.some((m) => m.id === settings.defaultModelId) ? settings.defaultModelId! : AUTO} onPick={(defaultModelId) => change({ defaultModelId })} /></div>
            <p className="mt-4 font-medium">What “Pick for me” aims for</p>
            <div className="mt-1.5"><Segmented label="What “Pick for me” aims for" value={settings.autoPreference} onChange={(autoPreference) => change({ autoPreference })} options={[["economy", "Economy"], ["balanced", "Balanced"], ["quality", "Quality"]]} /></div>
            <p className="mt-1.5 text-sm text-soft">{PREFERENCE_HELP[settings.autoPreference]}</p>
            <div className="mt-3"><Toggle label="Let “Pick for me” use paid models" help="Off: it only picks free models." checked={settings.autoPaid} onChange={(autoPaid) => change({ autoPaid })} /></div>
            <Toggle label="Let another AI finish" help="With “Pick for me”: if an AI runs out or breaks, a different one answers instead. Uses 1 more message. Never used when an AI says no." checked={settings.takeOver} onChange={(takeOver) => change({ takeOver })} />
            <Toggle label="Split prompts with several tasks" help="Each task goes to the model that suits it, and uses its own message. You see the plan before sending." checked={settings.split} onChange={(split) => change({ split })} />
            <p className="mt-3 font-medium">Connected now</p>
            <ul className="mt-1 text-sm">{providers.map((name) => <li key={name} className="flex justify-between border-b border-line py-2"><span className="flex items-center gap-2"><AiDot provider={name} />{brandName(name)}</span><span className="text-soft">{models.filter((m) => m.provider === name).length} models</span></li>)}</ul>
            <p className="mt-2 text-sm text-soft">{status?.connected === false ? "The AI connection says it isn't ready." : "Paying for an AI app usually doesn't cover using that AI here. Companies charge separately for that."}</p>
          </>
        ) : <p className="mt-1 text-soft">No AI is connected yet. You can still write notes, use Handoff, and paste answers back. Models show up here once an AI is connected.</p>}
        </section>
      )}
      {tab === "saving" && (
        <section aria-label="Saving" className="py-6">
        <h2 className="section-title">Token saving</h2>
        <p className="text-sm text-soft">How much of a long chat goes to the AI. Short chats are always sent whole.</p>
        <div className="mt-2"><Segmented label="Saving level" value={settings.level} onChange={(level) => change({ level })} options={[["light", "Light"], ["balanced", "Balanced"], ["max", "Max"]]} /></div>
        <p className="mt-1.5 text-sm text-soft">{LEVEL_HELP[settings.level]}</p>
        <h2 className="section-title mt-8">Spending</h2>
        <Toggle label="Monthly spending limit" help="Stops paid messages before they could pass the limit." checked={settings.monthlyLimit !== null} onChange={(on) => change({ monthlyLimit: on ? 5 : null })} />
        {settings.monthlyLimit !== null && (
          <label className="mt-1 flex items-center gap-2 text-sm">US dollars per month
            <input type="number" min={0} step={1} inputMode="decimal" className="field w-28" defaultValue={settings.monthlyLimit} onChange={(e) => { const n = e.target.valueAsNumber; if (Number.isFinite(n) && n >= 0) change({ monthlyLimit: n }); }} />
          </label>
        )}
        <p className="mt-2 text-sm text-soft">The limit uses estimated prices and only counts this browser. While it is on, models with an unknown price are blocked. Also set a limit on the AI company&apos;s own website.</p>
        </section>
      )}
      {tab === "prompts" && <PromptSettings />}
      {tab === "data" && (
        <section aria-label="Your data" className="py-6">
        <h2 className="section-title">Your data</h2>
        <p className="text-sm text-soft">Everything is saved in this browser only. Clearing the browser&apos;s site data deletes it. To move to another browser, export here and import there. <a className="text-accent underline" href="/privacy">What is saved, and what is sent</a></p>
        {storage && <p className="mt-2 text-sm">Using {fileSize(storage.used)}. The browser allows about {fileSize(storage.room)}.</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn" onClick={() => ws.exportAll().then((data) => { download("syntavi-export.json", JSON.stringify(data, null, 2), "application/json"); setNote("Exported."); }, () => setNote("The export didn't work. Reload the page and try again."))}>Export all data</button>
          <ImportButton />
          <button className="btn" onClick={bringIn}>Bring in from Claude or ChatGPT</button>
          <button className="btn-bad" onClick={() => setDeleting(true)}>Delete all data</button>
        </div>
        <p role="status" className="mt-2 text-sm">{note}</p>
        </section>
      )}
      {deleting && <Confirm title="Delete everything?" text="All chats, projects, pins, files, usage, and settings in this browser will be gone for good. Export first if you want a copy." action="Delete everything" onClose={() => setDeleting(false)}
        onConfirm={() => ws.deleteAll().then(() => go("/"), () => setNote("Deleting didn't work. Reload the page and try again."))} />}
    </Page>
  );
}
