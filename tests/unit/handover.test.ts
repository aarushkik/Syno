import { describe, expect, it } from "vitest";
import { chatGroups } from "@/lib/app/chat-groups";
import { handoverText, readsText } from "@/lib/app/handover";
import { createExample, EXAMPLE_TITLE } from "@/lib/app/sample";
import { activePath } from "@/lib/app/tree";
import { aiColor } from "@/lib/models/brands";
import { sampleAnswer } from "@/lib/providers/samples";
import { answer, failing, setup, textOf } from "./helpers";

const lastOf = (ws: Awaited<ReturnType<typeof setup>>["ws"], id: string) => ws.get().messages[id]!.at(-1)!;

describe("handing a chat over to another AI", () => {
  it("records who had it before and what the new AI was given", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "first question");
    expect(lastOf(ws, chat.id).handover).toBeUndefined();
    await ws.addPin(chat.id, "always metric units", null);
    await ws.setModel(chat.id, "b");
    await ws.send(chat.id, "second question");
    expect(lastOf(ws, chat.id).handover).toEqual({ from: "Model A", messages: 2, pins: 1, files: 0 });
    // What it says is true: the request really had them.
    expect(textOf(requests[1])).toMatch(/first question/);
    expect(textOf(requests[1])).toMatch(/always metric units/);
    await ws.send(chat.id, "third question");
    expect(lastOf(ws, chat.id).handover).toBeUndefined();
  });

  it("says why, when the AI before it failed", async () => {
    const { ws, net } = await setup();
    const chat = await ws.createChat(null);
    net.script = failing("model_down", "half an ans");
    await ws.send(chat.id, "question");
    net.script = answer();
    await ws.retry(chat.id, "b");
    expect(lastOf(ws, chat.id).handover).toEqual({ from: "Model A", because: "model_down", messages: 0, pins: 0, files: 0 });
    // Trying the same AI again is not a handover.
    net.script = failing("model_down");
    await ws.send(chat.id, "again");
    net.script = answer();
    await ws.retry(chat.id);
    expect(lastOf(ws, chat.id).handover).toBeUndefined();
  });

  it("survives an export and import", async () => {
    const { ws, storage } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "one");
    await ws.setModel(chat.id, "b");
    await ws.send(chat.id, "two");
    await ws.importData(JSON.stringify(await ws.exportAll()));
    const copy = ws.get().chats.find((c) => c.id !== chat.id)!;
    expect((await storage.loadChat(copy.id)).messages.at(-1)!.handover).toMatchObject({ from: "Model A", messages: 2 });
  });

  it("is explained in plain words", () => {
    expect(handoverText({ from: "ChatGPT", because: "daily_limit", messages: 4, pins: 1, files: 0 }, "Gemini")).toBe("ChatGPT ran out of messages for today. Gemini got 4 earlier messages and 1 pin.");
    expect(handoverText({ from: "ChatGPT", messages: 1, pins: 0, files: 2, summary: true }, "Claude")).toBe("Claude got 1 earlier message, 2 files, and a short summary of the rest.");
    expect(handoverText({ from: "ChatGPT", messages: 0, pins: 0, files: 0 }, "Claude")).toBe("Claude got your question.");
  });
});

describe("what the AI will read, in one sentence", () => {
  const item = (kind: string, more = {}) => ({ id: crypto.randomUUID(), kind, sent: true, ...more }) as never;
  it("counts only what is really sent, and a file once however many parts it has", () => {
    expect(readsText("Claude", [item("system"), item("new")])).toBe("Claude will read only your message.");
    expect(readsText("Claude", [item("pin"), item("message"), item("message"), item("message", { sent: false })])).toBe("Claude will read your message, plus 1 pin and 2 earlier messages.");
    expect(readsText("Gemini", [item("project"), item("note"), item("summary"), item("file", { fileId: "f" }), item("file", { fileId: "f" })])).toBe("Gemini will read your message, plus the project's instructions, 1 note, a short summary, and 1 file.");
  });
});

describe("the example chat", () => {
  it("shows Claude, then ChatGPT running out, then Gemini finishing, all marked as samples", async () => {
    const { ws, requests } = await setup();
    const id = await createExample(ws);
    await ws.openChat(id);
    const all = ws.get().messages[id]!;
    const path = activePath(all, {});
    expect(path.filter((m) => m.role === "assistant").map((m) => m.modelName)).toEqual(["Claude", "ChatGPT", "Gemini"]);
    expect(path.at(-1)!.handover).toMatchObject({ from: "ChatGPT", because: "daily_limit", messages: 4, pins: 1 });
    expect(all.find((m) => m.error)).toMatchObject({ modelName: "ChatGPT", status: "incomplete" });
    for (const m of all) if (m.role === "assistant" && !m.error) expect([m.modelId!.startsWith("demo/"), m.content.includes("didn't write it")]).toEqual([true, true]);
    expect(ws.get().pins[`chat:${id}`]).toHaveLength(1);
    expect(requests).toHaveLength(0);
    // Asking for it again opens the same one.
    expect(await createExample(ws)).toBe(id);
    expect(ws.get().chats.filter((c) => c.title === EXAMPLE_TITLE)).toHaveLength(1);
  });
});

describe("sample answers to the suggested next messages", () => {
  const next: [string, string[]][] = [
    ["Explain black holes simply", ["Explain it more simply", "Give me another example", "Quiz me on this"]],
    ["Help me plan my week", ["What should I do first?", "Make it fit in half the time", "What could go wrong?"]],
    ["Quiz me on World War 2", ["Give me a hint", "Make the next one harder", "Which parts should I review?"]],
  ];
  it("use what was said earlier, whichever AI is asked", () => {
    for (const [first, ideas] of next) for (const idea of ideas) for (const ai of ["ChatGPT", "Claude", "Gemini"]) {
      const text = sampleAnswer(ai, idea, [{ role: "user", content: first }, { role: "assistant", content: sampleAnswer("Gemini", first) }]);
      expect(text, `${idea} ${ai}`).not.toMatch(/not a real one/);
      expect(text).toContain(`${ai} didn't write it`);
    }
  });
  it("gives the hint that belongs to the question that was asked", () => {
    const hint = (ai: string) => sampleAnswer("Claude", "Give me a hint", [{ role: "user", content: "Quiz me on World War 2" }, { role: "assistant", content: sampleAnswer(ai, "Quiz me on World War 2") }]);
    expect(hint("ChatGPT")).toMatch(/Warsaw/);
    expect(hint("Gemini")).toMatch(/lord/i);
  });
  it("says the earlier chat was sent along when there is no sample", () => {
    expect(sampleAnswer("Claude", "xyz", [{ role: "user", content: "abc" }])).toMatch(/not a real one[\s\S]*Earlier messages/);
    expect(sampleAnswer("Claude", "xyz")).not.toMatch(/Earlier messages/);
  });
});

describe("the chat list", () => {
  it("is grouped by day, by the calendar and not by 24 hours", () => {
    const now = new Date(2026, 11, 24, 9, 0).getTime();
    const at = (day: number, hour = 12) => ({ updatedAt: new Date(2026, 11, day, hour).getTime() });
    const groups = chatGroups([at(24, 1), at(23, 23), at(23, 1), at(18), at(17, 1), at(2)], now);
    expect(groups.map((g) => [g.title, g.chats.length])).toEqual([["Today", 1], ["Yesterday", 2], ["Last 7 days", 2], ["Older", 1]]);
    expect(chatGroups([], now)).toEqual([]);
  });
});

describe("the color of each AI", () => {
  it("comes from the company, or from the name when an answer was pasted in", () => {
    expect(aiColor("Anthropic", "x")).toBe(aiColor(undefined, "Claude Opus"));
    expect(aiColor("OpenAI", "x")).toBe(aiColor(undefined, "GPT-5"));
    expect(aiColor("Google", "x")).not.toBe(aiColor("OpenAI", "x"));
    expect(aiColor(undefined, "Grok")).toBe(aiColor("Someone", "Other"));
  });
});
