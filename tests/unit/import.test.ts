import { describe, expect, it } from "vitest";
import { readChats, readPasted, readSharedText } from "@/lib/import";
import { setup } from "./helpers";

describe("pasted chats", () => {
  it.each([
    ["Claude and ChatGPT pages", "You said:\nHow do plants eat?\nChatGPT said:\nThey make sugar.\n\nFrom light.\nYou said:\nThanks"],
    ["simple labels", "Human: How do plants eat?\n\nAssistant: They make sugar.\n\nFrom light.\n\nHuman: Thanks"],
    ["Markdown exports", "## You\n\nHow do plants eat?\n\n## Claude\n\nThey make sugar.\n\nFrom light.\n\n## You\n\nThanks"],
    ["bold labels", "**User:** How do plants eat?\n\n**Claude:** They make sugar.\n\nFrom light.\n\n**User:** Thanks"],
  ])("reads %s", (_n, text) => {
    expect(readPasted(text)!.map((m) => [m.role, m.content])).toEqual([["user", "How do plants eat?"], ["assistant", "They make sugar.\n\nFrom light."], ["user", "Thanks"]]);
  });
  it("remembers which AI wrote it", () => {
    expect(readPasted("You: hi\nClaude: hello")![1]!.ai).toBe("Claude");
    expect(readPasted("You said:\nhi\nGemini said:\nhello")![1]!.ai).toBe("Gemini");
  });
  it("treats anything else as one prompt", () => {
    for (const text of ["Write a poem", "Note: You: should test this", "User: only one side", "Claude: a name in a story. He said hi."]) expect(readPasted(text)).toBeNull();
  });
});

const claude = [{ uuid: "1", name: "Plants", created_at: "2026-01-02T03:04:05Z", chat_messages: [
  { sender: "human", text: "How do plants eat?", created_at: "2026-01-02T03:04:05Z" },
  { sender: "assistant", text: "", content: [{ type: "text", text: "They make sugar." }, { type: "tool_use", input: {} }] },
] }, { uuid: "2", name: "", chat_messages: [] }];
const chatgpt = [{ title: "Stars", create_time: 1767323045, current_node: "c", mapping: {
  root: { id: "root", parent: null, message: null },
  a: { id: "a", parent: "root", message: { author: { role: "user" }, content: { parts: ["Why do stars shine?"] } } },
  old: { id: "old", parent: "a", message: { author: { role: "assistant" }, content: { parts: ["OLD VERSION"] } } },
  c: { id: "c", parent: "a", message: { author: { role: "assistant" }, content: { parts: ["Fusion."] } } },
} }];

describe("export files", () => {
  it("reads Claude's conversations.json and skips empty chats", () => {
    expect(readChats(JSON.stringify(claude))).toMatchObject([{ title: "Plants", from: "Claude", messages: [{ role: "user", content: "How do plants eat?" }, { role: "assistant", content: "They make sugar.", ai: "Claude" }] }]);
  });
  it("reads ChatGPT's file, following only the version that was shown", () => {
    const [chat] = readChats(JSON.stringify(chatgpt));
    expect(chat).toMatchObject({ title: "Stars", from: "ChatGPT", messages: [{ content: "Why do stars shine?" }, { content: "Fusion.", ai: "ChatGPT" }] });
    expect(JSON.stringify(chat)).not.toContain("OLD");
  });
  it.each(["nope", "{}", "[]", "[1]", '[{"chat_messages":"x"}]', '[{"mapping":{"a":{"parent":"a"}},"current_node":"a"}]'])("refuses %s with a clear message", (text) => {
    expect(() => readChats(text)).toThrow(/file/);
  });
});

describe("text sent from the browser button", () => {
  it("reads the text and never sends anything by itself", () => {
    expect(readSharedText("#/new?text=" + encodeURIComponent("héllo & <b>\nline"))).toBe("héllo & <b>\nline");
    for (const hash of ["", "#/chat/x", "#/new", "#/new?text=", "#/new?text=%E0%A4%A"]) expect(readSharedText(hash)).toBeNull();
    expect(readSharedText("#/new?text=" + "a".repeat(200_000))!.length).toBeLessThanOrEqual(100_000);
  });
});

it("an imported chat can be continued with any model", async () => {
  const { ws, requests, storage } = await setup();
  const ids = await ws.importChats(readChats(JSON.stringify([...claude, claude[0]])));
  expect(ids).toHaveLength(2);
  await ws.openChat(ids[0]!);
  await ws.send(ids[0]!, "And at night?");
  expect(requests[0]!.messages.map((m) => m.content)).toEqual(expect.arrayContaining(["How do plants eat?", "They make sugar.", "And at night?"]));
  expect((await storage.loadChat(ids[0]!)).messages[1]).toMatchObject({ modelName: "Claude", status: "complete" });
  expect((await storage.loadWorkspace()).chats.map((c) => c.title)).toEqual(["Plants", "Plants"]);
});
