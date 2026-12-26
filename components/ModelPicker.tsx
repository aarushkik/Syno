"use client";
import { Check, ChevronDown, Sparkles, Star } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { ModelInfo } from "@/lib/contract";
import { detailsOf, isDemo } from "@/lib/models/details";
import { AUTO } from "@/lib/router";
import { AiDot } from "./AiSwitcher";
import { run, useWs, ws } from "./hooks";
import { arrowKeys, IconButton, usePopover } from "./ui";

const room = (tokens: number) => (tokens >= 1_000_000 ? `${tokens / 1_000_000}M` : `${Math.round(tokens / 1000)}K`);
const STRENGTH = ["", "Light and quick", "Good all-around", "Strongest"];
const SKILLS = { code: "code", math: "math", writing: "writing" };

function describe(model: ModelInfo): string {
  // The preview's numbers are invented, so they aren't shown next to a real company's name.
  if (isDemo(model)) return model.free ? "Quick, for most questions" : "Stronger, and would cost money";
  const d = detailsOf(model);
  const price = model.free ? "Free" : d ? `$${d.inputPrice} in, $${d.outputPrice} out per 1M tokens` : "Price unknown";
  return [price, `${room(model.contextTokens)} tokens of room`, d && STRENGTH[d.strength], d?.goodAt.length ? `good at ${d.goodAt.map((g) => SKILLS[g]).join(", ")}` : null].filter(Boolean).join(" · ");
}
const PREFERENCE = { economy: "saves money", balanced: "balances cost and quality", quality: "picks the strongest" };

/** Lists every model by company, with search, favorites, and Auto. */
export function ModelPicker({ value, onPick, blockedProviders = [], label = "Model", text, className }: { label?: string; /** Replaces the usual look of the button. */ className?: string; /** Shown on the button instead of the model's name. */ text?: string; value: string; onPick: (id: string) => void; blockedProviders?: string[] }) {
  const models = useWs((s) => s.models);
  const { favorites, autoPreference, autoPaid } = useWs((s) => s.settings);
  const { id, trigger, pop, open, close } = usePopover();
  const [query, setQuery] = useState("");
  useEffect(() => {
    if (!open) return setQuery("");
    const frame = requestAnimationFrame(() => pop.current?.querySelector("input")?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, pop]);

  const wanted = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const found = (models ?? []).filter((m) => `${m.name} ${m.provider}`.toLowerCase().includes(wanted));
    const starred = wanted ? [] : found.filter((m) => favorites.includes(m.id));
    return [...(starred.length ? [["Favorites", starred] as const] : []), ...Map.groupBy(found, (m) => m.provider)];
  }, [models, favorites, wanted]);
  const current = models?.find((m) => m.id === value);
  const name = value === AUTO ? "Pick for me" : current?.name ?? (models ? "Pick a model" : "Loading models");
  const pick = (modelId: string) => {
    close();
    onPick(modelId);
  };
  const star = (modelId: string) => run(ws.updateSettings({ favorites: favorites.includes(modelId) ? favorites.filter((f) => f !== modelId) : [...favorites, modelId] }));
  const option = "flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-sm px-2.5 py-1.5 text-left hover:bg-hover focus-visible:bg-hover disabled:opacity-50";

  return (
    <>
      <button ref={trigger} type="button" popoverTarget={id} aria-haspopup="dialog" aria-expanded={open} aria-label={text ? `${text}, using ${name}` : `${label}: ${name}`} disabled={!models}
        className={className ?? "inline-flex min-h-9 min-w-0 max-w-full items-center gap-1.5 rounded-sm px-2 text-sm font-medium hover:bg-hover"}>
        {!text && value === AUTO && <Sparkles size={16} aria-hidden className="shrink-0 text-accent" />}<span className="truncate">{text === "All models" ? <>All<span className="max-sm:hidden"> models</span></> : text ?? name}</span><ChevronDown size={16} aria-hidden className="shrink-0 text-soft" />
      </button>
      <div ref={pop} id={id} popover="auto" role="dialog" aria-label="Choose a model" className="pop w-[min(25rem,calc(100vw-16px))] flex-col overflow-hidden [&:popover-open]:flex" onKeyDown={arrowKeys(pop, "input, [data-option]:not(:disabled)")}>
        {open && (
          <>
            <div className="border-b border-line p-2"><input type="search" className="field" placeholder="Search models" aria-label="Search models" value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } if (e.key === "Enter") pop.current?.querySelector<HTMLElement>("[data-option]:not(:disabled)")?.click(); }} /></div>
            <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
              {!wanted && (
                <button type="button" data-option aria-pressed={value === AUTO} className={`${option} w-full`} onClick={() => pick(AUTO)}>
                  <Sparkles size={18} aria-hidden className="shrink-0 text-accent" />
                  <span className="flex-1"><span className="font-medium">Pick for me</span>{" "}<span className="block text-xs text-soft">Picks a model for each message and {PREFERENCE[autoPreference]}.{autoPaid ? "" : " Free models only."}</span></span>
                  {value === AUTO && <Check size={18} aria-hidden className="text-accent" />}
                </button>
              )}
              {groups.map(([provider, list]) => (
                <section key={provider} aria-label={provider}>
                  {(list.length > 2 || provider === "Favorites") && <h3 className="kicker px-2.5 pb-1 pt-3">{provider}</h3>}
                  {list.map((m) => {
                    const blocked = blockedProviders.includes(m.provider);
                    const starred = favorites.includes(m.id);
                    return (
                      <div key={m.id} className="flex items-center">
                        <button type="button" data-option aria-pressed={value === m.id} disabled={blocked} className={option} onClick={() => pick(m.id)}>
                          <AiDot provider={m.provider} /><span className="min-w-0 flex-1"><span className="font-medium">{m.name}</span>{" "}<span className="block text-xs text-soft">{blocked ? "Blocked by this project" : describe(m)}</span></span>
                          {value === m.id && <Check size={18} aria-hidden className="shrink-0 text-accent" />}
                        </button>
                        <IconButton label={starred ? `Remove ${m.name} from favorites` : `Add ${m.name} to favorites`} icon={Star} aria-pressed={starred} onClick={() => star(m.id)} />
                      </div>
                    );
                  })}
                </section>
              ))}
              {!groups.length && <p className="p-3 text-sm text-soft">No model matches “{query.trim()}”. Try another word.</p>}
            </div>
          </>
        )}
      </div>
    </>
  );
}
