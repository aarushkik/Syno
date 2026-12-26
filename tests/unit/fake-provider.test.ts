import { sampleAnswer } from "@/lib/providers/samples";
import { describe, expect, it } from "vitest";
import type { ChatErrorCode, ChatEvent, ChatRequest } from "@/lib/contract";
import { createFakeProvider } from "@/lib/providers/fake";
import { describeProvider } from "../conformance";

describeProvider("The demo AI", () => createFakeProvider({ delayMs: 1 }));

const request = (over: Partial<ChatRequest> = {}): ChatRequest => ({
  chatId: "c", requestId: "r", modelId: "demo/quick", maxOutputTokens: 1000,
  messages: [{ role: "user", content: "hello" }], ...over,
});
const run = async (p: ReturnType<typeof createFakeProvider>, r = request()) => {
  const events: ChatEvent[] = [];
  for await (const e of p.chat(r, new AbortController().signal)) events.push(e);
  return events;
};

describe("demo AI", () => {
  it("has models from 3 companies, all marked as a demo", async () => {
    const models = await createFakeProvider().listModels();
    expect(new Set(models.map((m) => m.provider)).size).toBe(3);
    for (const m of models) expect(m.id).toMatch(/^demo\//);
  });

  it("counts down from 50, one per message", async () => {
    const p = createFakeProvider({ delayMs: 0 });
    expect(await p.getStatus()).toEqual({ connected: true, messagesLeft: 50, dailyLimit: 50 });
    await run(p);
    expect((await p.getStatus()).messagesLeft).toBe(49);
  });

  it("returns daily_limit once the 50 are used", async () => {
    const p = createFakeProvider({ delayMs: 0 });
    for (let i = 0; i < 50; i++) await run(p);
    expect(await run(p)).toMatchObject([{ type: "error", code: "daily_limit" }]);
    expect((await p.getStatus()).messagesLeft).toBe(0);
  });

  it("starts a new count on a new day", async () => {
    let now = Date.UTC(2026, 0, 1, 12);
    const p = createFakeProvider({ delayMs: 0, now: () => now });
    await run(p);
    now += 24 * 3600_000;
    expect((await p.getStatus()).messagesLeft).toBe(50);
  });

  const codes: ChatErrorCode[] = ["daily_limit", "rate_limit", "not_connected", "too_long", "model_down", "refused", "network", "unknown"];
  it.each(codes)("can be told to fail once with %s, then recovers", async (code) => {
    const p = createFakeProvider({ delayMs: 0 });
    p.failNext(code, false);
    expect(await run(p)).toMatchObject([{ type: "error", code }]);
    expect((await run(p)).at(-1)?.type).toBe("done");
  });

  it("can fail halfway, after some text", async () => {
    const p = createFakeProvider({ delayMs: 0 });
    p.failNext("network", true);
    const events = await run(p);
    expect(events[0]?.type).toBe("text");
    expect(events.at(-1)).toMatchObject({ type: "error", code: "network" });
  });

  it("rejects a model it does not have", async () => {
    expect(await run(createFakeProvider(), request({ modelId: "nope" }))).toMatchObject([{ type: "error", code: "model_down" }]);
  });

  it("returns too_long when the request exceeds the model's size", async () => {
    const big = request({ messages: [{ role: "user", content: "x".repeat(4 * 40_000) }] });
    expect(await run(createFakeProvider(), big)).toMatchObject([{ type: "error", code: "too_long" }]);
  });
});

describe("sample answers", () => {
  const questions = ["Explain black holes simply", "Help me plan my week", "Quiz me on World War 2", "Explain photosynthesis", "Explain photosynthesis and write a haiku", "Explain photosynthesis. Make a quiz", "Solve 3x + 5 = 20", "Write a haiku about snow", "hi", "anything else"];
  it("every one says it is a demo and that the named AI didn't write it", async () => {
    for (const { id, name } of await createFakeProvider().listModels()) for (const content of questions) {
      const events = await run(createFakeProvider({ delayMs: 0 }), request({ modelId: id, messages: [{ role: "user", content }] }));
      const text = events.map((e) => (e.type === "text" ? e.text : "")).join("");
      expect(text).toMatch(/demo answer/);
      expect(text).toMatch(new RegExp(`${name} didn't write it|not a real one`));
    }
  });
  it("mentions earlier messages only when there were some, not for a file", () => {
    expect(sampleAnswer("Claude", "anything", [{ role: "user", content: "Background for my next message. notes.md: hello" }])).not.toContain("Earlier messages");
    expect(sampleAnswer("Claude", "anything", [{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }])).toContain("Earlier messages");
  });
  it("different AIs answer the examples differently", async () => {
    const answers = await Promise.all(["demo/quick", "demo/thinker", "demo/tiny"].map(async (modelId) => JSON.stringify(await run(createFakeProvider({ delayMs: 0 }), request({ modelId, messages: [{ role: "user", content: questions[0]! }] })))));
    expect(new Set(answers).size).toBe(3);
  });
});

it("the daily limit can be raised for a site that many people share", async () => {
  const p = createFakeProvider({ delayMs: 0, dailyLimit: 2 });
  expect(await p.getStatus()).toMatchObject({ messagesLeft: 2, dailyLimit: 2 });
  await run(p);
  expect((await run(p)).at(-1)).toMatchObject({ type: "done" });
  expect(await run(p)).toMatchObject([{ type: "error", code: "daily_limit" }]);
});
