"use client";
import { useState } from "react";
import { formatCost } from "@/lib/models/cost";
import { estimateTokens } from "@/lib/packer/tokens";
import type { Message } from "@/lib/storage/types";
import { about } from "./hooks";
import { Markdown } from "./Markdown";
import { Modal } from "./Modal";

/** Two saved answers to the same question, next to each other. Uses no AI message. */
export function CompareDialog({ versions, onUse, onClose }: { versions: Message[]; onUse: (id: string) => void; onClose: () => void }) {
  const answers = versions.filter((v) => v.content);
  const [ids, setIds] = useState<[string, string]>([answers.at(-2)!.id, answers.at(-1)!.id]);
  return (
    <Modal title="Compare answers" onClose={onClose} size="max">
      <p className="mt-1 text-sm text-soft">Same question, different answers. Where they disagree is worth checking.</p>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {([0, 1] as const).map((side) => {
          const answer = answers.find((a) => a.id === ids[side])!;
          return (
            <section key={side} aria-label={side ? "Second answer" : "First answer"} className="min-w-0 rounded-md border border-line bg-page p-4">
              <select className="field py-1.5 text-sm font-semibold" aria-label={side ? "Second answer" : "First answer"} value={ids[side]} onChange={(e) => setIds(side ? [ids[0], e.target.value] : [e.target.value, ids[1]])}>
                {answers.map((a) => <option key={a.id} value={a.id}>{versions.indexOf(a) + 1}. {a.modelName}</option>)}
              </select>
              <p className="mt-2 text-xs text-soft">{about(estimateTokens(answer.content))} tokens{answer.usage && `, cost ${formatCost(answer.usage.cost)}, ${answer.usage.seconds.toFixed(1)} seconds`}{answer.status !== "complete" && ", incomplete"}</p>
              <div className="prose mt-3 max-h-[48dvh] overflow-y-auto text-sm wrap-anywhere" tabIndex={0} role="region" aria-label={`Answer from ${answer.modelName}`}><Markdown text={answer.content} /></div>
              <button type="button" className="btn mt-3" onClick={() => { onClose(); onUse(answer.id); }}>Continue with this one</button>
            </section>
          );
        })}
      </div>
      <div className="mt-4 flex justify-end"><button type="button" className="btn-main" onClick={onClose}>Done</button></div>
    </Modal>
  );
}
