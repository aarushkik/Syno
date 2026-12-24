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
  it("has models from 3 companies, all labeled Demo", async () => {
    const models = await createFakeProvider().listModels();
    expect(new Set(models.map((m) => m.provider)).size).toBe(3);
    for (const m of models) expect(m.provider).toMatch(/demo/i);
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
