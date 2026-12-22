import { describe, expect, it } from "vitest";
import type { ChatEvent } from "@/lib/contract";
import { toNdjson } from "@/lib/server/ndjson";

const lines = async (s: ReadableStream<Uint8Array>) =>
  (await new Response(s).text()).trim().split("\n").map((l) => JSON.parse(l) as ChatEvent);
const text = (t: string): ChatEvent => ({ type: "text", text: t });
const done: ChatEvent = { type: "done", modelId: "m" };

describe("toNdjson", () => {
  it("writes one JSON event per line, even when text has line breaks", async () => {
    expect(await lines(toNdjson(async function* () { yield text("a\nb"); yield done; }))).toEqual([text("a\nb"), done]);
  });
  it("ignores anything after the first ending", async () => {
    expect(await lines(toNdjson(async function* () { yield done; yield text("late"); yield done; }))).toEqual([done]);
  });
  it("adds an error if the provider just stops", async () => {
    expect(await lines(toNdjson(async function* () { yield text("a"); }))).toMatchObject([text("a"), { type: "error", code: "unknown" }]);
  });
  it("hides the provider's internal error text", async () => {
    const out = await lines(toNdjson(async function* () { yield text("a"); throw new Error("key sk-secret"); }));
    expect(out[1]).toMatchObject({ type: "error", code: "unknown" });
    expect(JSON.stringify(out)).not.toContain("secret");
  });
  it("cancels the provider when the reader goes away", async () => {
    let aborted = false;
    const stream = toNdjson(async function* (signal) {
      signal.addEventListener("abort", () => { aborted = true; });
      while (!signal.aborted) { yield text("a"); await new Promise((r) => setTimeout(r, 1)); }
    });
    const reader = stream.getReader();
    await reader.read();
    await reader.cancel();
    expect(aborted).toBe(true);
  });
});
