import type { ChatRequest, ModelInfo } from "@/lib/contract";
import { estimateTokens } from "@/lib/packer/tokens";
import type { UsageRecord } from "@/lib/storage/types";
import type { ModelDetails } from "./details";

/** An estimate in US dollars, or null when the price isn't known. */
export function costOf(model: ModelInfo, details: ModelDetails | null, inputTokens: number, outputTokens: number): number | null {
  if (model.free) return 0;
  if (!details) return null;
  return (inputTokens * details.inputPrice + outputTokens * details.outputPrice) / 1_000_000;
}

export function formatCost(cost: number | null): string {
  if (cost === null) return "unknown";
  if (cost === 0) return "$0";
  if (cost < 0.01) return "under $0.01";
  return `about $${cost.toFixed(2)}`;
}

/** How many tokens at the start of a request are the same as last time. Many AI companies charge less for those. */
export function repeatedStart(before: ChatRequest["messages"] | null, now: ChatRequest["messages"]): number {
  let same = 0;
  for (const [i, message] of now.entries()) {
    const old = before?.[i];
    if (!old || old.role !== message.role || old.content !== message.content) break;
    same += estimateTokens(message.content);
  }
  return same;
}

export const monthStart = (now: number) => new Date(new Date(now).getFullYear(), new Date(now).getMonth(), 1).getTime();
export const dayStart = (now: number) => new Date(now).setHours(0, 0, 0, 0);

/** What counts against the spending limit: the final cost, or the most it could be while it is still running. */
export const committed = (r: UsageRecord) => r.reserved ?? r.cost ?? 0;

export type UsageSummary = ReturnType<typeof summarizeUsage>;
export function summarizeUsage(records: UsageRecord[], since = 0) {
  const total = { requests: 0, sent: 0, leftOut: 0, output: 0, repeated: 0, cost: 0, unknownCosts: 0, failed: 0, reported: 0, reportedInput: 0, reportedOutput: 0 };
  for (const r of records) {
    if (r.at < since) continue;
    total.requests++;
    total.sent += r.sentTokens;
    total.leftOut += r.fullTokens - r.sentTokens;
    total.output += r.outputTokens ?? 0;
    total.repeated += r.repeatedTokens;
    if (r.cost === null) total.unknownCosts++;
    else total.cost += r.cost;
    if (r.outcome === "failed") total.failed++;
    if (r.reportedInput !== undefined) {
      total.reported++;
      total.reportedInput += r.reportedInput;
      total.reportedOutput += r.reportedOutput ?? 0;
    }
  }
  return total;
}
