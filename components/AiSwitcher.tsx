"use client";
import { Sparkles } from "lucide-react";
import type { ModelInfo } from "@/lib/contract";
import { AUTO } from "@/lib/router";
import { useWs } from "./hooks";
import { ModelPicker } from "./ModelPicker";

/** What people call each company's AI. */
const BRANDS: Record<string, string> = { OpenAI: "ChatGPT", Anthropic: "Claude", Google: "Gemini" };
const COLORS: Record<string, string> = { OpenAI: "var(--ai-green)", Anthropic: "var(--ai-orange)", Google: "var(--ai-blue)" };
const MOST = 5;

/** A color for each company, so it is easy to see who wrote what. */
export function AiDot({ provider }: { provider: string | undefined }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: COLORS[provider ?? ""] ?? "var(--edge)" }} />;
}

type Props = { value: string; onPick: (modelId: string) => void; blockedProviders?: string[] | undefined; /** Models a split prompt will use. */ splitBetween?: string[] | undefined };

/** One button for each AI, always in view. */
export function AiSwitcher({ value, onPick, blockedProviders = [], splitBetween }: Props) {
  const models = useWs((s) => s.models) ?? [];
  const favorites = useWs((s) => s.settings.favorites);
  const companies = [...Map.groupBy(models, (m) => m.provider)].slice(0, MOST);
  const current = models.find((m) => m.id === value);
  /** A favorite if there is one, then a free model, then the first. */
  const usual = (list: ModelInfo[]) => list.find((m) => favorites.includes(m.id)) ?? list.find((m) => m.free) ?? list[0]!;
  const splitting = !!splitBetween?.length;
  const chip = (on: boolean) => `inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full border px-3 text-sm max-sm:gap-1.5 max-sm:px-2.5 font-medium disabled:cursor-default ${on ? "border-accent bg-accent-soft text-ink" : "border-line bg-raised text-soft enabled:hover:border-edge enabled:hover:text-ink"}`;
  return (
    <div className="mb-1 flex items-center gap-1.5 overflow-x-auto p-1 [scrollbar-width:none] sm:flex-wrap" role="group" aria-label={splitting ? "Your prompt is split between these AIs" : "Choose an AI"}>
      <button type="button" className={chip(!splitting && value === AUTO)} aria-pressed={!splitting && value === AUTO} disabled={splitting} title="Picks the best AI for each message" onClick={() => onPick(AUTO)}><Sparkles size={14} aria-hidden className="text-accent" />Auto</button>
      {companies.map(([provider, list]) => {
        const on = splitting ? list.some((m) => splitBetween.includes(m.id)) : current?.provider === provider;
        const name = !splitting && on && current && current.id !== usual(list).id ? current.name : BRANDS[provider] ?? provider;
        return (
          <button key={provider} type="button" className={chip(on)} aria-pressed={on} disabled={splitting || blockedProviders.includes(provider)} title={blockedProviders.includes(provider) ? "Blocked by this project" : undefined} onClick={() => onPick(usual(list).id)}>
            <AiDot provider={provider} />{name}
          </button>
        );
      })}
      {!splitting && <ModelPicker value={value} onPick={onPick} blockedProviders={blockedProviders} text="All models" />}
    </div>
  );
}
