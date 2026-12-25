import type { ChatErrorCode } from "@/lib/contract";
import type { PackReportItem } from "@/lib/packer/types";
import type { Handover, Message } from "@/lib/storage/types";

const WHY: Record<ChatErrorCode, string> = {
  daily_limit: "ran out of messages for today", rate_limit: "got too many messages at once", not_connected: "wasn't connected", too_long: "didn't have enough room",
  model_down: "wasn't working", refused: "declined to answer", network: "lost its connection", unknown: "had a problem",
};

type Next = { modelId: string; modelName: string; questionId: string; history: Message[]; all: Message[]; report: PackReportItem[]; files: number };

/** What to record when a different AI answers than the one before it. Counted from the real request. */
export function handoverFor({ modelId, modelName, questionId, history, all, report, files }: Next): Handover | null {
  const tried = all.findLast((m) => m.role === "assistant" && m.parentId === questionId && m.status !== "complete" && m.error);
  if (tried?.modelId === modelId) return null;
  const before = tried ?? history.findLast((m) => m.role === "assistant");
  if (!before?.modelName || before.parts || before.modelName === modelName) return null;
  const sent = (kind: PackReportItem["kind"]) => report.filter((i) => i.kind === kind && i.sent).length;
  return {
    from: before.modelName, ...(tried ? { because: tried.error!.code } : {}),
    messages: sent("message"), pins: sent("pin"), files, ...(sent("summary") ? { summary: true } : {}),
  };
}

/** "2 pins", or nothing for zero. */
export const count = (n: number, one: string) => (n ? [`${n} ${one}${n === 1 ? "" : "s"}`] : []);

export const listWords = (words: string[]) => (words.length > 2 ? `${words.slice(0, -1).join(", ")}, and ${words.at(-1)}` : words.join(" and "));

/** One sentence about a request: what the AI will read. */
export function readsText(name: string, report: PackReportItem[]): string {
  const sent = report.filter((i) => i.sent);
  const of = (kind: PackReportItem["kind"]) => sent.filter((i) => i.kind === kind).length;
  const words = [
    ...(of("project") ? ["the project's instructions"] : []), ...count(of("pin"), "pin"), ...count(of("note"), "note"), ...(of("summary") ? ["a short summary"] : []),
    ...count(of("message"), "earlier message"), ...count(new Set(sent.flatMap((i) => i.fileId ?? [])).size, "file"),
  ];
  return words.length ? `${name} will read your message, plus ${listWords(words)}.` : `${name} will read only your message.`;
}

export function handoverText({ from, because, messages, pins, files, summary }: Handover, to: string): string {
  const got = [...count(messages, "earlier message"), ...count(pins, "pin"), ...count(files, "file"), ...(summary ? ["a short summary of the rest"] : [])];
  const list = listWords(got);
  return `${because ? `${from} ${WHY[because]}. ` : ""}${to} got ${list || "your question"}.`;
}
