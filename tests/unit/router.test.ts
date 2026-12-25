import { describe, expect, it } from "vitest";
import type { ModelInfo } from "@/lib/contract";
import type { ModelDetails } from "@/lib/models/details";
import { classify, rankModels } from "@/lib/router";

const info = (id: string, free: boolean, contextTokens = 100_000): ModelInfo => ({ id, name: id, provider: id.split("/")[0]!, contextTokens, free });
const models = [info("a/small", true), info("a/big", false), info("b/mid", true), info("b/code", false), info("c/mystery", false)];
const details: Record<string, ModelDetails> = {
  "a/small": { strength: 1, inputPrice: 0, outputPrice: 0, goodAt: [] }, "a/big": { strength: 3, inputPrice: 10, outputPrice: 30, goodAt: ["writing"] },
  "b/mid": { strength: 2, inputPrice: 0, outputPrice: 0, goodAt: [] }, "b/code": { strength: 3, inputPrice: 3, outputPrice: 9, goodAt: ["code"] },
};
const choose = (text: string, over: Partial<Parameters<typeof rankModels>[0]> = {}) =>
  rankModels({ text, models, detailsOf: (m) => details[m.id] ?? null, preference: "balanced", allowPaid: true, blockedProviders: [], resting: [], historyTokens: 0, lastModelId: null, ...over });
const first = (...a: Parameters<typeof choose>) => choose(...a)[0]?.model.id;

describe("what kind of task is it", () => {
  it.each([
    ["fix this typo", "simple"], ["Thanks!", "simple"],
    ["Debug this:\n```js\nfoo()\n```\nTypeError: foo is not a function", "code"],
    ["Prove that the square root of 2 is irrational, step by step", "math"],
    ["Write a persuasive essay about school uniforms", "writing"],
  ])("%s -> %s", (text, task) => expect(classify(text, 0).task).toBe(task));
  it("rates hard tasks higher than easy ones", () => {
    expect(classify("Refactor this architecture and analyze the trade-offs step by step\n```ts\ncode\n```", 0).level).toBeGreaterThan(classify("rename this", 0).level);
  });
});

describe("Auto mode with token saving off", () => {
  const sizes = [info("a/small", true, 30_000), info("b/mid", true, 120_000)];
  it("prefers an AI with room for the whole chat, but only then", () => {
    expect(first("fix this typo", { models: sizes, historyTokens: 50_000 })).toBe("a/small");
    expect(first("fix this typo", { models: sizes, historyTokens: 50_000, sendAll: true })).toBe("b/mid");
    expect(first("fix this typo", { models: sizes, historyTokens: 500, sendAll: true })).toBe("a/small");
  });
  it("picks the one with the most room when none can hold it all", () => {
    expect(first("fix this typo", { models: sizes, historyTokens: 900_000, sendAll: true })).toBe("b/mid");
  });
  it("never picks a paid model without permission, even for its room", () => {
    expect(first("fix this typo", { models: [...sizes, info("a/big", false, 2_000_000)], historyTokens: 900_000, sendAll: true, allowPaid: false })).toBe("b/mid");
  });
});

describe("Auto mode", () => {
  it("uses a small model for easy tasks and a strong one for hard tasks", () => {
    expect(first("fix this typo")).toBe("a/small");
    expect(first("Debug and refactor this architecture step by step:\n```ts\ncode\n```")).toBe("b/code");
  });
  it("Economy leans cheaper and Quality leans stronger", () => {
    const text = "Explain how photosynthesis works for my class notes, with the main stages";
    expect(details[first(text, { preference: "economy" })!]!.strength).toBeLessThan(details[first(text, { preference: "quality" })!]!.strength);
  });
  it("never picks a paid model unless allowed, even for hard tasks", () => {
    for (const { model } of choose("Debug this architecture step by step ```code```", { allowPaid: false })) expect(model.free).toBe(true);
  });
  it("never picks a blocked company", () => {
    for (const { model } of choose("Debug this ```code```", { blockedProviders: ["b"] })) expect(model.provider).not.toBe("b");
  });
  it("skips models that just failed", () => {
    expect(first("fix this typo", { resting: ["a/small"] })).not.toBe("a/small");
  });
  it("skips models that are too small for the chat", () => {
    expect(choose("hi", { models: [info("a/small", true, 2000), info("b/mid", true)], historyTokens: 5000 }).map((c) => c.model.id)).toEqual(["b/mid"]);
  });
  it("stays with the same model when it is good enough", () => {
    expect(first("ok thanks", { lastModelId: "b/mid", models: [info("b/other", true), info("b/mid", true)] })).toBe("b/mid");
  });
  it("explains itself in plain words, and says when a price isn't known", () => {
    expect(choose("fix this typo")[0]!.reason).toMatch(/simple/i);
    expect(choose("x", { models: [info("c/mystery", false)] })[0]!.reason).toMatch(/price.*isn't known/i);
  });
  it("returns nothing when no model is allowed", () => {
    expect(choose("x", { models: [info("a/big", false)], allowPaid: false })).toEqual([]);
  });
});
