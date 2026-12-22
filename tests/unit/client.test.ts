import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatEvent, ChatRequest } from "@/lib/contract";
import { api } from "@/lib/client/api";

const request: ChatRequest = { chatId: "c", requestId: "r", modelId: "m", messages: [{ role: "user", content: "x" }], maxOutputTokens: 1 };
const run = async (body: BodyInit | null, status = 200) => {
  vi.stubGlobal("fetch", async () => new Response(body, { status }));
  const events: ChatEvent[] = [];
  for await (const e of api.chat(request, new AbortController().signal)) events.push(e);
  return events;
};
afterEach(() => vi.unstubAllGlobals());

describe("reading the answer stream", () => {
  it("handles lines and letters cut at any byte", async () => {
    const bytes = new TextEncoder().encode('{"type":"text","text":"héllo 🎉"}\n{"type":"done","modelId":"m"}\n');
    const stream = new ReadableStream({ start(c) { for (const b of bytes) c.enqueue(new Uint8Array([b])); c.close(); } });
    expect(await run(stream)).toEqual([{ type: "text", text: "héllo 🎉" }, { type: "done", modelId: "m" }]);
  });
  it("reports a network error if the stream ends early", async () => {
    expect((await run('{"type":"text","text":"a"}\n')).at(-1)).toMatchObject({ type: "error", code: "network" });
  });
  it("reports an error for junk or a server crash page", async () => {
    expect(await run("<html>", 500)).toMatchObject([{ type: "error", code: "unknown" }]);
  });
  it("passes on errors sent with a bad status", async () => {
    expect(await run('{"type":"error","code":"too_long","message":"big"}\n', 413)).toMatchObject([{ code: "too_long" }]);
  });
  it("reports a network error if the server can't be reached", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("failed"); });
    const events = [];
    for await (const e of api.chat(request, new AbortController().signal)) events.push(e);
    expect(events).toMatchObject([{ type: "error", code: "network" }]);
  });
});
