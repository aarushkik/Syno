"use client";
import { Split } from "lucide-react";
import { useState } from "react";
import type { SplitPlan } from "@/lib/split";
import { AUTO } from "@/lib/router";
import { run, ws } from "./hooks";
import { ModelPicker } from "./ModelPicker";

const n = (x: number) => x.toLocaleString("en-US");

/** How a split prompt compares with other ways to send it. Says so when it isn't cheaper. */
export function splitSavings({ sentTokens, oneModelTokens, everyModelTokens, models }: Pick<SplitPlan, "sentTokens" | "oneModelTokens" | "everyModelTokens" | "models">): string {
  if (models < 2) return `About ${n(sentTokens)} tokens. As one normal message it would be about ${n(oneModelTokens)}.`;
  const saved = everyModelTokens - sentTokens;
  return saved > 0
    ? `About ${n(sentTokens)} tokens: ${n(saved)} fewer (${Math.round((saved / everyModelTokens) * 100)}%) than asking all ${models} models the whole thing. One model alone would be about ${n(oneModelTokens)}.`
    : `About ${n(sentTokens)} tokens. That isn't fewer than asking all ${models} models the whole thing (about ${n(everyModelTokens)}), because this chat is short.`;
}

type Props = { plan: SplitPlan; on: boolean; onPick: (part: number, modelId: string | null) => void; picks: Record<number, string>; blockedProviders?: string[] | undefined };

/** Shows how a prompt will be divided, before anything is sent. */
export function SplitBar({ plan, on, onPick, picks, blockedProviders }: Props) {
  const [open, setOpen] = useState(false);
  const count = plan.parts.length;
  const toggle = (split: boolean) => run(ws.updateSettings({ split }));
  if (!on) return (
    <p className="flex flex-wrap items-center gap-x-2 border-b border-line px-4 py-2 text-sm text-soft"><Split size={16} aria-hidden />This looks like {count} tasks.<button type="button" className="link" onClick={() => toggle(true)}>Split across models</button></p>
  );
  const names = [...new Set(plan.parts.flatMap((p) => (p.planned.model ? [p.planned.model.name] : [])))];
  return (
    <section aria-label="Split plan" className="arrive border-b border-line px-4 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-1">
        <h2 className="flex min-w-0 flex-1 basis-48 items-center gap-2"><Split size={16} aria-hidden className="shrink-0 text-accent" /><span>{count} tasks for {names.length > 1 ? `${names.length} AIs` : names[0] ?? "one AI"}. Uses {count} messages.</span></h2>
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide" : "Change"}</button>
        <button type="button" className="link" onClick={() => toggle(false)}>Send as one</button>
      </div>
      {open && (
        <>
          <ol className="mt-1 max-h-[26dvh] overflow-y-auto">
            {plan.parts.map((part, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-4 shrink-0 text-xs tabular-nums text-soft">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{part.title}</span>
                <span className="max-w-[45%] shrink-0"><ModelPicker value={part.planned.model?.id ?? ""} label={`Model for part ${i + 1}`} onPick={(id) => onPick(i, id === AUTO ? null : id)} {...(blockedProviders ? { blockedProviders } : {})} /></span>
              </li>
            ))}
          </ol>
          <p className="pt-1 text-xs text-soft">{splitSavings(plan)}{Object.keys(picks).length > 0 && <button type="button" className="link py-0 text-xs" onClick={() => plan.parts.forEach((_, i) => onPick(i, null))}>Undo my picks</button>}</p>
        </>
      )}
    </section>
  );
}
