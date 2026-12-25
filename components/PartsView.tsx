"use client";
import { errorHelp } from "@/lib/app/errors";
import type { ModelInfo } from "@/lib/contract";
import type { Message } from "@/lib/storage/types";
import { aiColor } from "@/lib/models/brands";
import { AiDot } from "./AiSwitcher";
import { Markdown } from "./Markdown";
import { splitSavings } from "./SplitBar";

/** An answer made of parts, with the model that wrote each one. */
export function PartsView({ message, models, busy, last, onRetry }: { message: Message; models: ModelInfo[] | null; busy: boolean; last: boolean; onRetry: (part: number, modelId?: string) => void }) {
  return (
    <div className="space-y-5">
      {message.parts!.map((part, i) => {
        const provider = models?.find((m) => m.id === part.modelId)?.provider;
        const help = part.error && errorHelp(part.error);
        const other = models?.find((m) => m.id !== part.modelId && m.free);
        return (
          <section key={i} aria-label={`Part ${i + 1}: ${part.title}`} className="border-l-[3px] pl-4" style={{ borderColor: aiColor(provider, part.modelName) }}>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="text-lg font-bold">{part.title}</h3>
              <span className="badge"><AiDot provider={provider} />{part.modelName}</span>
              {part.status === "incomplete" && <span className="badge border-bad text-bad">Incomplete</span>}
            </div>
            {part.content ? <div className="prose mt-1.5"><Markdown text={part.content} /></div>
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
      {message.split && message.status !== "streaming" && <p className="text-xs text-soft">{message.parts!.length} answers, joined on this device. {splitSavings(message.split)}</p>}
    </div>
  );
}
