"use client";
import { Sparkles } from "lucide-react";
import type { CSSProperties } from "react";
import type { ModelInfo } from "@/lib/contract";
import { aiColor, brandName } from "@/lib/models/brands";
import { AUTO } from "@/lib/router";
import { useWs } from "./hooks";
import { ModelPicker } from "./ModelPicker";

const MOST = 5;

/** A color for each company, so it is easy to see who wrote what. */
export function AiDot({ provider }: { provider: string | undefined }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: aiColor(provider) }} />;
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
  const cell = (color: string, soft = `color-mix(in srgb, ${color} 13%, var(--raised))`) => ({ "--cell": color, "--cell-soft": soft }) as CSSProperties;
  return (
    <div className={`flex flex-wrap overflow-hidden rounded-t-[12px] border-b border-line bg-side ${companies.length <= 3 && !splitting ? "ai-cells" : ""}`} role="group" aria-label={splitting ? "Your prompt is split between these AIs" : "Choose an AI"}>
      <button type="button" className="ai-cell" style={cell("linear-gradient(90deg, var(--ai-green) 33%, var(--ai-orange) 33% 66%, var(--ai-blue) 66%)", "var(--raised)")} aria-pressed={!splitting && value === AUTO} disabled={splitting} title="Easy questions go to a lighter AI, hard ones to a stronger AI" onClick={() => onPick(AUTO)}><Sparkles size={14} aria-hidden className="max-sm:hidden" />Pick for me</button>
      {companies.map(([provider, list]) => {
        const on = splitting ? list.some((m) => splitBetween.includes(m.id)) : current?.provider === provider;
        const name = !splitting && on && current && current.id !== usual(list).id ? current.name : brandName(provider);
        const blocked = blockedProviders.includes(provider);
        return (
          <button key={provider} type="button" className={`ai-cell ${blocked ? "line-through opacity-50" : ""}`} style={cell(aiColor(provider))} aria-pressed={on} disabled={splitting || blocked} title={blocked ? "Blocked by this project" : name} onClick={() => onPick(usual(list).id)}>
            <span className="truncate">{name}</span>
          </button>
        );
      })}
      {!splitting && <ModelPicker value={value} onPick={onPick} blockedProviders={blockedProviders} text="All models" className="ml-auto inline-flex min-h-[42px] items-center justify-center gap-1.5 border-l border-line px-4 text-sm text-soft outline-offset-[-3px] hover:bg-hover hover:text-ink max-sm:ml-0 max-sm:gap-0.5 max-sm:border-l-0 max-sm:px-1 max-sm:text-[12.5px]" />}
    </div>
  );
}
