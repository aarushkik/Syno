import { deleteDB, openDB } from "idb";
import { describe, expect, it } from "vitest";
import { pack } from "@/lib/packer";
import { createIndexedDbStorage } from "@/lib/storage/indexeddb";
import { answer, setup, textOf } from "./helpers";

const GOAL = "Finish the  *lab report*\nby Friday";
const DECISION = "We use metric units — always.";
const TODO = "Ask Ms. Alvarez about chapter 9?";

describe("project notes", () => {
  it("goals, decisions, and open to-dos are in every request word for word, even in a long trimmed chat", async () => {
    const { ws, requests, net } = await setup();
    net.script = answer("a long answer ".repeat(400));
    await ws.updateSettings({ level: "max" });
    const p = await ws.createProject("P");
    const scope = `project:${p.id}` as const;
    await ws.addNote(scope, "goal", GOAL);
    await ws.addNote(scope, "decision", DECISION);
    await ws.addNote(scope, "todo", TODO);
    const chat = await ws.createChat(p.id);
    for (let i = 0; i < 12; i++) await ws.send(chat.id, `question ${i}`);
    expect(textOf(requests.at(-1))).toContain("not shown here");
    for (const r of requests) for (const text of [GOAL, DECISION, TODO]) expect(r.messages[0]!.content).toContain(text);
  });
  it("finished to-dos are not sent", async () => {
    const { ws, requests } = await setup();
    const p = await ws.createProject("P");
    const scope = `project:${p.id}` as const;
    const note = await ws.addNote(scope, "todo", TODO);
    await ws.saveNote({ ...note, done: true });
    const chat = await ws.createChat(p.id);
    await ws.send(chat.id, "hi");
    expect(textOf(requests[0])).not.toContain(TODO);
  });
  it("stay in their own project, survive a refresh, and go away with the project", async () => {
    const { ws, requests, storage, name } = await setup();
    const p = await ws.createProject("P");
    const scope = `project:${p.id}` as const;
    await ws.addNote(scope, "goal", GOAL);
    const other = await ws.createChat((await ws.createProject("Other")).id);
    await ws.send(other.id, "hi");
    expect(textOf(requests[0])).not.toContain("lab report");
    const again = (await setup(name)).ws;
    await again.openScope(scope);
    expect(again.get().notes[scope]?.[0]?.text).toBe(GOAL);
    await ws.deleteProject(p.id);
    expect((await storage.loadScope(scope)).notes).toEqual([]);
  });
  it("the report lists them as always sent", () => {
    const r = pack({
      systemInstructions: "S", projectInstructions: "", pins: [], notes: [{ id: "n", kind: "decision", text: DECISION }], messages: [], files: [], newMessage: "x",
      model: { id: "m", name: "M", contextTokens: 100_000 }, maxOutputTokens: 100, level: "max", removed: [], forced: [], previous: null,
    });
    expect(r.report.find((i) => i.id === "n")).toMatchObject({ kind: "note", label: "Decision", sent: true, required: true });
  });
});

it("chats saved by the first version survive the upgrade", async () => {
  const name = "upgrade-test";
  await deleteDB(name);
  const old = await openDB(name, 1, {
    upgrade(db) {
      db.createObjectStore("projects", { keyPath: "id" });
      db.createObjectStore("chats", { keyPath: "id" }).createIndex("projectId", "projectId");
      db.createObjectStore("messages", { keyPath: "id" }).createIndex("chatId", "chatId");
      db.createObjectStore("pins", { keyPath: "id" }).createIndex("scope", "scope");
      db.createObjectStore("files", { keyPath: "id" }).createIndex("scope", "scope");
      db.createObjectStore("usage", { keyPath: "id" });
      db.createObjectStore("drafts", { keyPath: "chatId" });
      db.createObjectStore("settings");
    },
  });
  await old.put("projects", { id: "p", name: "Old project", instructions: "", createdAt: 1 });
  await old.put("messages", { id: "m", chatId: "c", order: 1, role: "user", content: "old message", createdAt: 1, status: "complete" });
  old.close();
  const storage = createIndexedDbStorage(name);
  expect((await storage.loadWorkspace()).projects[0]?.name).toBe("Old project");
  expect((await storage.loadChat("c")).messages[0]?.content).toBe("old message");
  expect((await storage.loadScope("project:p")).notes).toEqual([]);
});
