import { describe, expect, it } from "vitest";
import { pack } from "@/lib/packer";
import { estimateTokens } from "@/lib/packer/tokens";
import type { PackInput } from "@/lib/packer/types";

describe("guessing tokens", () => {
  it("counts English, accents, code, and curly quotes as before: characters divided by 4", () => {
    for (const text of ["Hello there, how are you?", "¿Cómo estás, señor Núñez?", "const a = [1, 2];\n", "“Quotes” — and dashes…", "Tiếng Việt"])
      expect(estimateTokens(text)).toBe(Math.ceil(text.length / 4));
  });
  it("counts Chinese, Japanese, and Korean as about one token for each character", () => {
    for (const text of ["今天天气很好我们去公园散步", "きょうはいいてんきですね", "오늘날씨가정말좋네요"]) expect(estimateTokens(text)).toBe(text.length);
  });
  it("counts alphabets like Russian, Arabic, Greek, and Hindi as about one token for two characters", () => {
    for (const text of ["Привет", "مرحبا", "Καλημέρα", "नमस्ते"]) expect(estimateTokens(text)).toBe(Math.ceil(text.length / 2));
  });
  it("adds up mixed text, and emoji count too", () => {
    expect(estimateTokens("abcd今天")).toBe(3);
    expect(estimateTokens("🎄")).toBe(2);
    expect(estimateTokens("")).toBe(0);
  });
  it("stays fast on a very long text", () => {
    const long = "今天 weather ".repeat(200_000);
    const start = performance.now();
    estimateTokens(long);
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("a long chat in Chinese", () => {
  const input: PackInput = {
    systemInstructions: "S", projectInstructions: "", pins: [], notes: [], files: [], newMessage: "我们下一步做什么？",
    messages: Array.from({ length: 60 }, (_, i) => ({ id: `m${i}`, role: i % 2 ? "assistant" as const : "user" as const, content: `第${i}条：${"河边的石头和花园里的窗户".repeat(40)}` })),
    model: { id: "m", name: "M", contextTokens: 100_000 }, maxOutputTokens: 1000, level: "max", removed: [], forced: [], previous: null,
  };
  it("is held to the real limit, not four times as much", () => {
    const r = pack(input);
    expect(r.ok).toBe(true);
    expect(r.messages.map((m) => m.content).join("").length).toBeLessThan(6_500);
    expect(r.messages.at(-1)?.content).toBe("我们下一步做什么？");
    expect(r.messages.length).toBeGreaterThan(4);
  });
});
