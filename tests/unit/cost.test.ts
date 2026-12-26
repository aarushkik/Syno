import { describe, expect, it } from "vitest";
import { costOf, formatCost, monthStart, repeatedStart, summarizeUsage } from "@/lib/models/cost";
import type { UsageRecord } from "@/lib/storage/types";

const model = { id: "m", name: "M", provider: "P", contextTokens: 1000, free: false };
const price = { strength: 2 as const, inputPrice: 2, outputPrice: 10, goodAt: [] };

describe("costs", () => {
  it("uses prices per million tokens", () => expect(costOf(model, price, 1_000_000, 100_000)).toBeCloseTo(3));
  it("is zero for free models and unknown without a price", () => {
    expect(costOf({ ...model, free: true }, null, 5000, 5000)).toBe(0);
    expect(costOf(model, null, 5000, 5000)).toBeNull();
  });
  it("never shows unknown as zero", () => {
    expect(formatCost(null)).toBe("unknown");
    expect(formatCost(0)).toBe("$0");
    expect(formatCost(0.0004)).toBe("under $0.01");
    expect(formatCost(1.5)).toBe("about $1.50");
  });
});

it("measures how much of a request repeats the one before", () => {
  const a = [{ role: "system" as const, content: "x".repeat(400) }, { role: "user" as const, content: "one" }];
  expect(repeatedStart(a, [a[0]!, { role: "user", content: "two" }])).toBe(100);
  expect(repeatedStart(null, a)).toBe(0);
  expect(repeatedStart(a, [{ role: "system", content: "changed" }, a[1]!])).toBe(0);
});

it("adds up usage, keeping reported, estimated, and unknown apart", () => {
  const now = new Date(2026, 5, 15, 12).getTime();
  const r = (over: Partial<UsageRecord>): UsageRecord => ({ id: "x", at: now, chatId: "c", projectId: null, modelId: "m", modelName: "M", provider: "P", sentTokens: 100, fullTokens: 300, repeatedTokens: 0, outputTokens: 10, cost: 1, outcome: "complete", ...over });
  const s = summarizeUsage([r({}), r({ cost: null, reportedInput: 120 }), r({ outcome: "failed", at: new Date(2026, 4, 30).getTime() })], monthStart(now));
  expect(s).toMatchObject({ requests: 2, sent: 200, leftOut: 400, cost: 1, unknownCosts: 1, failed: 0, reportedInput: 120, reported: 1 });
});
