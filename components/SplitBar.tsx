"use client";
import { Split } from "lucide-react";
import type { SplitPlan } from "@/lib/split";
import { AUTO } from "@/lib/router";
import { run, ws } from "./hooks";
import { ModelPicker } from "./ModelPicker";

const n = (x: number) => x.toLocaleString("en-US");

/** How a split prompt compares with other ways to send it. Says so when it isn't cheaper. */
export function splitSavings({ sentTokens, oneModelTokens, everyModelTokens, models }: Pick<SplitPlan, "sentTokens" | "oneModelTokens" | "everyModelTokens" | "models">): string {
  if (models < 2) return `About ${n(sentTokens)} tokens. One message with everything would be about ${n(oneModelTokens)}.`;
  const saved = everyModelTokens - sentTokens;
  return saved > 0
    ? `About ${n(sentTokens)} tokens: ${n(saved)} fewer (${Math.round((saved / everyModelTokens) * 100)}%) than sending everything to all ${models} models. One model alone would be about ${n(oneModelTokens)}.`
    : `About ${n(sentTokens)} tokens. That isn't fewer than sending everything to all ${models} models (about ${n(everyModelTokens)}), because your prompt is short.`;
}

type Props = { plan: SplitPlan; on: boolean; onPick: (part: number, modelId: string | null) => void; picks: Record<number, string>; blockedProviders?: string[] | undefined };

/** Shows how a prompt will be divided, before anything is sent. */
export function SplitBar({ plan, on, onPick, picks, blockedProviders }: Props) {
  const count = plan.parts.length;
  const toggle = (split: boolean) => run(ws.updateSettings({ split }));
  if (!on) return (
    <p className="flex flex-wrap items-center gap-x-2 border-b border-line px-4 py-2 text-sm text-soft"><Split size={16} aria-hidden />This looks like {count} tasks.<button type="button" className="link" onClick={() => toggle(true)}>Split across models</button></p>
  );
  return (
    <section aria-label="Split plan" className="arrive border-b border-line px-3 pb-2 pt-3">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Split size={16} aria-hidden className="text-accent" />{count} tasks, {count} messages</h2>
        <button type="button" className="link" onClick={() => toggle(false)}>Send as 1 message</button>
      </div>
      <ol className="mt-1 max-h-[26dvh] overflow-y-auto">
        {plan.parts.map((part, i) => (
          <li key={i} className="flex items-center gap-2 px-1">
            <span className="w-4 shrink-0 text-xs tabular-nums text-soft">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-sm">{part.title}</span>
            <span className="max-w-[45%] shrink-0"><ModelPicker value={part.planned.model?.id ?? ""} label={`Model for part ${i + 1}`} onPick={(id) => onPick(i, id === AUTO ? null : id)} {...(blockedProviders ? { blockedProviders } : {})} /></span>
          </li>
        ))}
      </ol>
      <p className="px-1 pt-1 text-xs text-soft">{splitSavings(plan)}{Object.keys(picks).length > 0 && <button type="button" className="link py-0 text-xs" onClick={() => plan.parts.forEach((_, i) => onPick(i, null))}>Undo my picks</button>}</p>
    </section>
  );
}
