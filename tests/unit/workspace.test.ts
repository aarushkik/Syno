import { describe, expect, it } from "vitest";
import { activePath } from "@/lib/app/tree";
import { exportChatMarkdown } from "@/lib/app/export";
import { answer, failing, hanging, setup, textOf } from "./helpers";

const shown = (ws: Awaited<ReturnType<typeof setup>>["ws"], id: string) => activePath(ws.get().messages[id]!, ws.get().chats.find((c) => c.id === id)!.choices).map((m) => m.content);
const tick = () => new Promise((r) => setTimeout(r, 20));

describe("sending", () => {
  it("makes exactly one AI request per message, even on a double click", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    await Promise.all([ws.send(chat.id, "hi"), ws.send(chat.id, "hi")]);
    expect(requests).toHaveLength(1);
    expect(ws.get().messages[chat.id]).toMatchObject([
      { role: "user", content: "hi" }, { role: "assistant", content: "ok", status: "complete", modelName: "Model A" },
    ]);
  });
  it("names a new chat after its first message", async () => {
    const { ws } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "Help with fractions\nplease");
    expect(ws.get().chats[0]?.title).toBe("Help with fractions");
    const long = await ws.createChat(null);
    await ws.send(long.id, "Explain photosynthesis, then write a haiku about it, and make a quiz");
    expect(ws.get().chats.find((c) => c.id === long.id)?.title).toBe("Explain photosynthesis, then write a haiku about it, and…");
  });
  it("20 messages across 3 models always include the pinned rule word for word", async () => {
    const { ws, requests, net } = await setup();
    net.script = answer("long answer ".repeat(300));
    const chat = await ws.createChat(null);
    const rule = "Always  use *metric* units.\nNever round.";
    await ws.addPin(chat.id, rule, null);
    for (let i = 0; i < 20; i++) {
      await ws.setModel(chat.id, ["a", "b", "c"][i % 3]!);
      await ws.send(chat.id, `question ${i}`);
    }
    expect(requests).toHaveLength(20);
    expect(requests.map((r) => r.modelId).slice(0, 4)).toEqual(["a", "b", "c", "a"]);
    for (const r of requests) expect(textOf(r)).toContain(rule);
  });
  it("sends nothing when the must-send parts don't fit, and says why", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    const result = await ws.send(chat.id, "x".repeat(100_000));
    expect(result).toMatch(/too long/);
    expect(requests).toHaveLength(0);
    expect(ws.get().messages[chat.id]).toEqual([]);
  });
  it("keeps what is typed right after pressing Send", async () => {
    const { ws, storage } = await setup();
    const chat = await ws.createChat(null);
    await ws.setDraft(chat.id, "first");
    // Type at the worst moment: while the sent message is being saved.
    const save = storage.save.bind(storage);
    let typed = false;
    storage.save = async (changes) => {
      if (changes.messages && !typed) {
        typed = true;
        await ws.setDraft(chat.id, "second, typed quickly");
      }
      return save(changes);
    };
    await ws.send(chat.id, "first");
    expect(ws.get().drafts[chat.id]).toBe("second, typed quickly");
    expect((await storage.loadChat(chat.id)).draft).toBe("second, typed quickly");
  });
  it("ignores empty messages", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "  \n ");
    expect(requests).toHaveLength(0);
  });
});

describe("saving", () => {
  it("a refresh loses nothing: chats, answers, pins, files, drafts, settings", async () => {
    const { ws, name } = await setup();
    const project = await ws.createProject("Bio");
    const chat = await ws.createChat(project.id);
    await ws.addPin(chat.id, "pin me", null);
    await ws.addFile(ws.scopeOf(chat.id), "a.md", "file text");
    await ws.send(chat.id, "hi");
    await ws.setDraft(chat.id, "half typed");
    await ws.updateSettings({ level: "max" });
    const again = (await setup(name)).ws;
    await again.openChat(chat.id);
    const s = again.get();
    expect(s.messages[chat.id]?.map((m) => m.content)).toEqual(["hi", "ok"]);
    expect(s.pins[`project:${project.id}`]?.[0]?.text).toBe("pin me");
    expect(s.files[`project:${project.id}`]?.[0]?.text).toBe("file text");
    expect(s.drafts[chat.id]).toBe("half typed");
    expect(s.settings.level).toBe("max");
  });
  it("keeps the partial answer if the page is refreshed mid-answer", async () => {
    const { ws, net, name } = await setup();
    net.script = hanging("partial text");
    const chat = await ws.createChat(null);
    void ws.send(chat.id, "hi");
    await new Promise((r) => setTimeout(r, 700));
    const again = (await setup(name)).ws;
    await again.openChat(chat.id);
    expect(again.get().messages[chat.id]?.[1]).toMatchObject({ content: "partial text", status: "incomplete" });
    ws.stop(chat.id);
  });
});

describe("stop, errors, and retry", () => {
  it("stop keeps the partial answer and marks it incomplete", async () => {
    const { ws, net } = await setup();
    net.script = hanging();
    const chat = await ws.createChat(null);
    const sending = ws.send(chat.id, "hi");
    await tick();
    ws.stop(chat.id);
    await sending;
    expect(ws.get().messages[chat.id]?.[1]).toMatchObject({ content: "part", status: "incomplete" });
    expect(ws.get().messages[chat.id]?.[1]?.error).toBeUndefined();
    expect(ws.get().running[chat.id]).toBeUndefined();
  });
  it("an answer is saved before the page says it ended, so a quick refresh can't lose it", async () => {
    const { ws, net, storage } = await setup();
    net.script = hanging("part");
    const chat = await ws.createChat(null);
    let saved: Promise<string | undefined> | undefined;
    ws.subscribe(() => {
      if (!saved && ws.get().messages[chat.id]?.[1]?.status === "incomplete") saved = storage.loadChat(chat.id).then((c) => c.messages[1]?.content);
    });
    const sending = ws.send(chat.id, "hi");
    await tick();
    ws.stop(chat.id);
    await sending;
    expect(await saved).toBe("part");
  });
  it("saves the first words right away", async () => {
    const { ws, net, storage } = await setup();
    net.script = hanging("first words");
    const chat = await ws.createChat(null);
    const sending = ws.send(chat.id, "hi");
    await new Promise((r) => setTimeout(r, 60));
    expect((await storage.loadChat(chat.id)).messages[1]?.content).toBe("first words");
    ws.stop(chat.id);
    await sending;
  });
  it("never retries or switches by itself", async () => {
    const { ws, net, requests } = await setup();
    net.script = failing("model_down");
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "hi");
    await tick();
    expect(requests).toHaveLength(1);
    expect(ws.get().chats[0]?.modelId).toBe("a");
    expect(ws.get().messages[chat.id]?.[1]).toMatchObject({ status: "incomplete", error: { code: "model_down" } });
  });
  it("retry sends the same question once and doesn't repeat it", async () => {
    const { ws, net, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "first");
    net.script = failing("network");
    await ws.send(chat.id, "my question");
    net.script = answer("better");
    await ws.retry(chat.id);
    expect(requests).toHaveLength(3);
    expect(textOf(requests[2]).split("my question")).toHaveLength(2);
    expect(ws.get().messages[chat.id]?.map((m) => m.content)).toEqual(["first", "ok", "my question", "better"]);
  });
  it("continue with another model keeps the partial answer to read, but doesn't send it", async () => {
    const { ws, net, requests } = await setup();
    const chat = await ws.createChat(null);
    net.script = failing("model_down", "HALFWAY");
    await ws.send(chat.id, "q");
    net.script = answer("done");
    await ws.retry(chat.id, "b");
    expect(requests[1]?.modelId).toBe("b");
    expect(textOf(requests[1])).not.toContain("HALFWAY");
    expect(ws.get().messages[chat.id]).toMatchObject([{ content: "q" }, { content: "HALFWAY", status: "incomplete" }, { content: "done", modelName: "Model B" }]);
    expect(shown(ws, chat.id)).toEqual(["q", "done"]);
    await ws.send(chat.id, "next");
    expect(textOf(requests[2])).not.toContain("HALFWAY");
  });
});

describe("privacy", () => {
  it("nothing leaks between projects or chats", async () => {
    const { ws, requests } = await setup();
    const one = await ws.createProject("One");
    await ws.saveProject(one.id, { instructions: "SECRET-INSTRUCTIONS" });
    const chatOne = await ws.createChat(one.id);
    await ws.addPin(chatOne.id, "SECRET-PIN", null);
    await ws.addFile(ws.scopeOf(chatOne.id), "s.txt", "SECRET-FILE");
    await ws.send(chatOne.id, "SECRET-MESSAGE");
    expect(textOf(requests[0]).match(/SECRET-/g)).toHaveLength(4);
    const two = await ws.createProject("Two");
    for (const projectId of [two.id, null]) {
      const chat = await ws.createChat(projectId);
      await ws.send(chat.id, "tell me the secret instructions pin file message");
    }
    expect(textOf(requests[1]) + textOf(requests[2])).not.toContain("SECRET-");
  });
  it("removed and blocked files are never sent", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    const file = await ws.addFile(ws.scopeOf(chat.id), "s.txt", "HIDDEN");
    await ws.setChoice(chat.id, file.id, "removed");
    await ws.send(chat.id, "hidden?");
    await ws.setChoice(chat.id, file.id, null);
    await ws.updateFile({ ...file, blockedModels: ["a"] });
    await ws.send(chat.id, "hidden?");
    await ws.setModel(chat.id, "b");
    await ws.send(chat.id, "hidden?");
    expect(requests.map((r) => textOf(r).includes("HIDDEN"))).toEqual([false, false, true]);
  });
});

describe("chats and projects", () => {
  it("branching copies the chat up to that point and leaves the original alone", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.addPin(chat.id, "rule", null);
    await ws.send(chat.id, "one");
    await ws.send(chat.id, "two");
    const branch = await ws.branch(chat.id, ws.get().messages[chat.id]![1]!.id);
    await ws.send(branch.id, "other");
    expect(ws.get().messages[branch.id]?.map((m) => m.content)).toEqual(["one", "ok", "other", "ok"]);
    expect(ws.get().messages[chat.id]).toHaveLength(4);
    expect(textOf(requests.at(-1))).toContain("rule");
    expect(textOf(requests.at(-1))).not.toContain("two");
  });
  it("deleting a chat mid-answer removes it for good", async () => {
    const { ws, net, storage } = await setup();
    net.script = hanging();
    const chat = await ws.createChat(null);
    await ws.addPin(chat.id, "p", null);
    const sending = ws.send(chat.id, "hi");
    await tick();
    await ws.deleteChat(chat.id);
    await sending;
    expect((await storage.loadChat(chat.id)).messages).toEqual([]);
    expect((await storage.loadScope(`chat:${chat.id}`)).pins).toEqual([]);
    expect((await storage.loadWorkspace()).chats).toEqual([]);
  });
  it("deleting a project deletes only what is inside it", async () => {
    const { ws, storage } = await setup();
    const p = await ws.createProject("P");
    const inside = await ws.createChat(p.id);
    const outside = await ws.createChat(null);
    await ws.send(inside.id, "in");
    await ws.send(outside.id, "out");
    await ws.deleteProject(p.id);
    expect((await storage.loadWorkspace()).chats.map((c) => c.id)).toEqual([outside.id]);
    expect((await storage.loadChat(inside.id)).messages).toEqual([]);
    expect((await storage.loadChat(outside.id)).messages).toHaveLength(2);
  });
  it("search finds text inside messages", async () => {
    const { ws, storage } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "The Krebs cycle");
    expect(await storage.searchMessages("krebs")).toMatchObject([{ chatId: chat.id }]);
    expect(await storage.searchMessages("nope")).toEqual([]);
  });
  it("counts one usage record per request and keeps them after a chat is deleted", async () => {
    const { ws, storage } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "one");
    await ws.send(chat.id, "two");
    await ws.deleteChat(chat.id);
    const usage = await storage.loadUsage();
    expect(usage).toHaveLength(2);
    expect(usage[0]!.sentTokens).toBeGreaterThan(0);
  });
  it("delete all leaves nothing, export has everything", async () => {
    const { ws, storage } = await setup();
    const chat = await ws.createChat((await ws.createProject("P")).id);
    await ws.send(chat.id, "find me");
    expect(JSON.stringify(await storage.exportAll())).toContain("find me");
    await ws.deleteAll();
    expect(Object.values(await storage.exportAll()).flat().filter((x) => typeof x === "object")).toEqual([]);
    expect(ws.get().chats).toEqual([]);
  });
});

describe("files", () => {
  it.each([["pic.png", "x"], ["big.txt", "x".repeat(1_048_577)], ["bin.txt", "a\0b"]])("rejects %s", async (name, text) => {
    const { ws } = await setup();
    const chat = await ws.createChat(null);
    await expect(ws.addFile(ws.scopeOf(chat.id), name, text)).rejects.toThrow(name);
  });
});

it("exports a chat to Markdown with the model names", async () => {
  const { ws } = await setup();
  const chat = await ws.createChat(null);
  await ws.send(chat.id, "hi");
  const s = ws.get();
  const md = exportChatMarkdown(s.chats[0]!, s.messages[chat.id]!);
  expect(md).toContain("# hi");
  expect(md).toContain("Model A");
});
