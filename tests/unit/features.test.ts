import { describe, expect, it } from "vitest";
import { activePath, versionsOf } from "@/lib/app/tree";
import { answer, failing, hanging, MODELS, NO_PRICE, PAID, setup, textOf } from "./helpers";

type Ws = Awaited<ReturnType<typeof setup>>["ws"];
const chatOf = (ws: Ws, id: string) => ws.get().chats.find((c) => c.id === id)!;
const path = (ws: Ws, id: string) => activePath(ws.get().messages[id]!, chatOf(ws, id).choices);
const shown = (ws: Ws, id: string) => path(ws, id).map((m) => m.content);

describe("editing and asking again", () => {
  it("editing a message makes a new version and keeps the old one with its answers", async () => {
    const { ws, requests, net } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "one");
    await ws.send(chat.id, "two");
    net.script = answer("new");
    const first = path(ws, chat.id)[0]!;
    await ws.edit(chat.id, first.id, "one, edited");
    expect(shown(ws, chat.id)).toEqual(["one, edited", "new"]);
    expect(textOf(requests.at(-1))).not.toContain("two");
    await ws.showVersion(chat.id, first.id);
    expect(shown(ws, chat.id)).toEqual(["one", "ok", "two", "ok"]);
    await ws.send(chat.id, "three");
    expect(shown(ws, chat.id)).toEqual(["one", "ok", "two", "ok", "three", "new"]);
    expect(textOf(requests.at(-1))).not.toContain("edited");
  });
  it("asking again keeps every answer, and works on an older answer with another model", async () => {
    const { ws, net, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "one");
    await ws.send(chat.id, "two");
    net.script = answer("better");
    await ws.regenerate(chat.id, path(ws, chat.id)[1]!.id, "b");
    expect(shown(ws, chat.id)).toEqual(["one", "better"]);
    expect(requests.at(-1)).toMatchObject({ modelId: "b" });
    expect(textOf(requests.at(-1))).not.toContain("two");
    expect(versionsOf(ws.get().messages[chat.id]!, path(ws, chat.id)[1]!).map((m) => m.content)).toEqual(["ok", "better"]);
    expect(chatOf(ws, chat.id).modelId).toBe("a");
  });
  it("versions survive a refresh, and branching copies only what is shown", async () => {
    const { ws, name } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "old text");
    await ws.edit(chat.id, path(ws, chat.id)[0]!.id, "new text");
    await ws.showVersion(chat.id, ws.get().messages[chat.id]![0]!.id);
    const again = (await setup(name)).ws;
    await again.openChat(chat.id);
    expect(shown(again, chat.id)).toEqual(["old text", "ok"]);
    const branch = await again.branch(chat.id, path(again, chat.id)[1]!.id);
    expect(again.get().messages[branch.id]!.map((m) => m.content)).toEqual(["old text", "ok"]);
  });
});

describe("Auto mode in a chat", () => {
  it("picks a model for each message, says why, and stays on Auto", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.setModel(chat.id, "auto");
    await ws.send(chat.id, "hi");
    expect(MODELS.map((m) => m.id)).toContain(requests[0]!.modelId);
    expect(path(ws, chat.id)[1]!.autoReason).toMatch(/simple/i);
    expect(chatOf(ws, chat.id).modelId).toBe("auto");
  });
  it("with taking over turned off, one message is still one request when the model fails, and the next one avoids that model", async () => {
    const { ws, net, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.setModel(chat.id, "auto");
    net.script = failing("model_down");
    await ws.updateSettings({ takeOver: false });
    await ws.send(chat.id, "hi");
    expect(requests).toHaveLength(1);
    net.script = answer();
    await ws.send(chat.id, "hi again");
    expect(requests[1]!.modelId).not.toBe(requests[0]!.modelId);
  });
  it("only uses paid models when allowed", async () => {
    const { ws, net, requests } = await setup();
    net.models = [PAID];
    await ws.loadModels();
    const chat = await ws.createChat(null);
    await ws.setModel(chat.id, "auto");
    expect(await ws.send(chat.id, "hi")).toMatch(/no AI to pick/);
    await ws.updateSettings({ autoPaid: true });
    expect(await ws.send(chat.id, "hi")).toBeNull();
    expect(requests).toHaveLength(1);
  });
  it("a project can block a company, for Auto and by hand", async () => {
    const { ws, net, requests } = await setup();
    net.models = [...MODELS, { ...MODELS[0]!, id: "x", provider: "Blocked Co" }];
    await ws.loadModels();
    const project = await ws.createProject("P");
    await ws.saveProject(project.id, { blockedProviders: ["Demo"] });
    const chat = await ws.createChat(project.id);
    await ws.setModel(chat.id, "a");
    expect(await ws.send(chat.id, "hi")).toMatch(/blocked/i);
    await ws.setModel(chat.id, "auto");
    await ws.send(chat.id, "hi");
    expect(requests.map((r) => r.modelId)).toEqual(["x"]);
  });
});

describe("usage and spending limit", () => {
  const paid = async (limit: number | null) => {
    const t = await setup();
    t.net.models = [PAID, NO_PRICE, ...MODELS];
    await t.ws.loadModels();
    await t.ws.updateSettings({ monthlyLimit: limit });
    const chat = await t.ws.createChat(null);
    await t.ws.setModel(chat.id, PAID.id);
    return { ...t, chat };
  };
  it("records estimates, and what the company reported when it does", async () => {
    const { ws, net, storage, chat } = await paid(null);
    net.script = async function* (r) {
      yield { type: "text", text: "x".repeat(400) };
      yield { type: "done", modelId: r.modelId, inputTokens: 1_000_000, outputTokens: 100_000 };
    };
    await ws.send(chat.id, "hi");
    const [usage] = await storage.loadUsage();
    expect(usage).toMatchObject({ chatId: chat.id, provider: "PaidCo", outputTokens: 100, reportedInput: 1_000_000, outcome: "complete" });
    expect(usage!.cost).toBeCloseTo(2.8);
    expect(usage!.reserved).toBeUndefined();
    expect(path(ws, chat.id)[1]!.usage).toMatchObject({ reportedOutput: 100_000 });
  });
  it("unknown numbers stay unknown", async () => {
    const { ws, storage, chat } = await paid(null);
    await ws.setModel(chat.id, NO_PRICE.id);
    await ws.send(chat.id, "hi");
    const [usage] = await storage.loadUsage();
    expect(usage!.cost).toBeNull();
    expect(usage).not.toHaveProperty("reportedInput");
  });
  it("blocks a message that could pass the limit, before anything is sent", async () => {
    const { ws, requests, chat } = await paid(0.001);
    expect(await ws.send(chat.id, "hi")).toMatch(/spending limit/i);
    expect(requests).toHaveLength(0);
    expect(ws.get().messages[chat.id]).toEqual([]);
    await ws.setModel(chat.id, "a");
    expect(await ws.send(chat.id, "free still works")).toBeNull();
  });
  it("won't guess: with a limit on, a model with an unknown price is blocked", async () => {
    const { ws, requests, chat } = await paid(5);
    await ws.setModel(chat.id, NO_PRICE.id);
    expect(await ws.send(chat.id, "hi")).toMatch(/price/i);
    expect(requests).toHaveLength(0);
  });
  it("two requests at the same moment can't both use the last of the budget", async () => {
    const { ws, net, requests, chat } = await paid(0.02);
    net.script = hanging();
    const other = await ws.createChat(null);
    await ws.setModel(other.id, PAID.id);
    const both = [ws.send(chat.id, "one"), ws.send(other.id, "two")];
    await new Promise((r) => setTimeout(r, 80));
    expect(requests).toHaveLength(1);
    ws.stop(chat.id);
    ws.stop(other.id);
    expect((await Promise.all(both)).filter((p) => /limit/.test(p ?? ""))).toHaveLength(1);
  });
  it("measures the start that repeats from one message to the next", async () => {
    const { ws, storage } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "one");
    await ws.send(chat.id, "two");
    // Both can be sent in the same millisecond, so the time can't tell them apart. The second one always sends more.
    const usage = (await storage.loadUsage()).sort((x, y) => x.sentTokens - y.sentTokens);
    expect(usage).toHaveLength(2);
    expect(usage[0]!.repeatedTokens).toBe(0);
    expect(usage[1]!.repeatedTokens).toBeGreaterThan(20);
  });
});

describe("files", () => {
  it("replacing a file sends the new version and keeps the old one", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    const file = await ws.addFile(ws.scopeOf(chat.id), "a.md", "OLD-TEXT");
    await ws.replaceFile(file, "a.md", "NEW-TEXT");
    await ws.send(chat.id, "text?");
    expect(textOf(requests[0])).toContain("NEW-TEXT");
    expect(textOf(requests[0])).not.toContain("OLD-TEXT");
    expect(path(ws, chat.id)[1]!.sources).toMatchObject([{ name: "a.md", version: 2 }]);
    const now = ws.get().files[ws.scopeOf(chat.id)]![0]!;
    expect(now.history).toMatchObject([{ version: 1, text: "OLD-TEXT" }]);
    await ws.restoreFile(now, 1);
    expect(ws.get().files[ws.scopeOf(chat.id)]![0]).toMatchObject({ version: 3, text: "OLD-TEXT" });
  });
  it("private files are never sent to any model", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    const file = await ws.addFile(ws.scopeOf(chat.id), "a.md", "PRIVATE-TEXT");
    await ws.updateFile({ ...file, private: true, pinned: true });
    for (const id of ["a", "b", "auto"]) {
      await ws.setModel(chat.id, id);
      await ws.send(chat.id, "private text?");
    }
    expect(requests).toHaveLength(3);
    expect(requests.map(textOf).join()).not.toContain("PRIVATE-TEXT");
  });
  it("pinned files are sent even when nothing matches", async () => {
    const { ws, requests, net } = await setup();
    net.script = answer("filler words ".repeat(900));
    await ws.updateSettings({ level: "max" });
    const chat = await ws.createChat(null);
    const file = await ws.addFile(ws.scopeOf(chat.id), "a.md", "zebra\n".repeat(800) + "LAST-LINE");
    await ws.updateFile({ ...file, pinned: true });
    for (let i = 0; i < 5; i++) await ws.send(chat.id, `hello ${i}`);
    expect(textOf(requests.at(-1))).toContain("LAST-LINE");
  });
});

it("archiving hides nothing from storage and can be undone", async () => {
  const { ws, storage } = await setup();
  const project = await ws.createProject("P");
  const chat = await ws.createChat(null);
  await ws.archiveChat(chat.id, true);
  await ws.archiveProject(project.id, true);
  expect((await storage.loadWorkspace()).chats[0]).toMatchObject({ archived: true });
  expect((await storage.loadWorkspace()).projects[0]).toMatchObject({ archived: true });
  await ws.archiveChat(chat.id, false);
  expect(chatOf(ws, chat.id).archived).toBe(false);
});

it("versions, choices, and file history move with an export", async () => {
  const { ws, storage } = await setup();
  const project = await ws.createProject("P");
  const chat = await ws.createChat(project.id);
  const file = await ws.addFile(ws.scopeOf(chat.id), "a.md", "v1");
  await ws.replaceFile(file, "a.md", "v2");
  await ws.send(chat.id, "old");
  await ws.edit(chat.id, path(ws, chat.id)[0]!.id, "new");
  await ws.showVersion(chat.id, ws.get().messages[chat.id]![0]!.id);
  const there = await setup();
  await there.ws.importData(JSON.stringify(await ws.exportProject(project.id)));
  const copy = there.ws.get().chats[0]!;
  await there.ws.openChat(copy.id);
  expect(shown(there.ws, copy.id)).toEqual(["old", "ok"]);
  expect(there.ws.get().messages[copy.id]).toHaveLength(4);
  const moved = there.ws.get().files[there.ws.scopeOf(copy.id)]![0]!;
  expect(moved.history[0]!.text).toBe("v1");
  expect(path(there.ws, copy.id)[1]!.sources![0]!.fileId).toBe(moved.id);

});
