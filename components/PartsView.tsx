"use client";
import type { CSSProperties } from "react";
import { listWords } from "@/lib/app/handover";
import { errorHelp } from "@/lib/app/errors";
import { forReading } from "@/lib/app/reading";
import type { ModelInfo } from "@/lib/contract";
import type { Message } from "@/lib/storage/types";
import { aiColor } from "@/lib/models/brands";
import { Markdown } from "./Markdown";
import { splitSavings } from "./SplitBar";

/** An answer made of parts, with the model that wrote each one. */
export function PartsView({ message, models, busy, last, onRetry }: { message: Message; models: ModelInfo[] | null; busy: boolean; last: boolean; onRetry: (part: number, modelId?: string) => void }) {
  return (
    <div className="space-y-4">
      <p className="font-serif text-lg font-semibold italic">Shared between {listWords([...new Set(message.parts!.map((part) => part.modelName))])}</p>
      {message.parts!.map((part, i) => {
        const provider = models?.find((m) => m.id === part.modelId)?.provider;
        const help = part.error && errorHelp(part.error);
        const other = models?.find((m) => m.id !== part.modelId && m.free);
        return (
          <section key={i} aria-label={`Part ${i + 1}: ${part.title}`} className="part" style={{ "--part": aiColor(provider, part.modelName) } as CSSProperties}>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="font-serif text-xl font-semibold">{part.title}</h3>
              <span className="text-xs font-bold" style={{ color: aiColor(provider, part.modelName) }}>{part.modelName}</span>
              {part.content && part.modelId?.startsWith("demo/") && <span className="badge">Sample</span>}
              {part.status === "incomplete" && <span className="badge border-bad text-bad">Incomplete</span>}
            </div>
            {part.content ? <div className="prose mt-1.5"><Markdown text={forReading(part.content, part.status === "streaming")} /></div>
              : part.status === "streaming" ? <p className="waiting flex items-center gap-1 py-2" aria-label="Waiting for this part"><span className="size-2 rounded-full bg-accent" /><span className="size-2 rounded-full bg-accent" /><span className="size-2 rounded-full bg-accent" /></p>
              : !help && <p className="mt-1 text-soft">Stopped before any text arrived.</p>}
            {part.status === "incomplete" && (
              <div className="mt-2 text-sm" role={help ? "alert" : undefined}>
                {help && <p><strong className="text-bad">{help.title}</strong> {help.next}</p>}
                {last && part.error?.code !== "refused" && (
                  <p className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" className="btn" disabled={busy} onClick={() => onRetry(i)}>Try this part again</button>
                    {other && <button type="button" className="btn" disabled={busy} onClick={() => onRetry(i, other.id)}>Try it with {other.name}</button>}
                    <span className="text-xs text-soft">Uses 1 message.</span>
                  </p>
                )}
              </div>
            )}
          </section>
        );
      })}
      {message.split && message.parts!.every((part) => part.status === "complete") && <p className="border-t border-dashed border-edge pt-2 text-xs text-soft">{message.parts!.length} answers, joined on this device. {splitSavings(message.split)}</p>}
    </div>
  );
}
