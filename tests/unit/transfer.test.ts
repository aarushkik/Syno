import { describe, expect, it } from "vitest";
import { projectExport, readImport } from "@/lib/app/transfer";
import { setup, textOf } from "./helpers";

async function filled() {
  const t = await setup();
  const { ws } = t;
  const p = await ws.createProject("Bio", "Use simple words");
  const scope = `project:${p.id}` as const;
  await ws.addNote(scope, "goal", "Pass the test");
  const file = await ws.addFile(scope, "a.md", "FILE TEXT");
  await ws.updateFile({ ...file, blockedModels: ["b"] });
  const chat = await ws.createChat(p.id);
  await ws.send(chat.id, "héllo 🎉");
  const [question] = ws.get().messages[chat.id]!;
  await ws.addPin(chat.id, "PIN", question!.id);
  await ws.setChoice(chat.id, `${file.id}#0`, "removed");
  await ws.setDraft(chat.id, "half typed");
  const loose = await ws.createChat(null);
  await ws.send(loose.id, "PRIVATE OTHER CHAT");
  return { ...t, p, chat, file };
}

describe("moving a project to another browser", () => {
  it("brings everything in the project and nothing else", async () => {
    const { storage, p } = await filled();
    const text = JSON.stringify(await projectExport(storage, p.id));
    expect(text).not.toContain("PRIVATE OTHER CHAT");
    const there = await setup();
    const { projects, chats } = await there.ws.importData(text);
    expect([projects, chats]).toEqual([1, 1]);
    const s = there.ws.get();
    const chat = s.chats[0]!;
    await there.ws.openChat(chat.id);
    const scope = `project:${s.projects[0]!.id}` as const;
    const now = there.ws.get();
    expect(now.projects[0]).toMatchObject({ name: "Bio", instructions: "Use simple words" });
    expect(now.messages[chat.id]?.map((m) => m.content)).toEqual(["héllo 🎉", "ok"]);
    expect(now.notes[scope]?.[0]?.text).toBe("Pass the test");
    expect(now.files[scope]?.[0]).toMatchObject({ text: "FILE TEXT", blockedModels: ["b"] });
    expect(now.pins[scope]?.[0]).toMatchObject({ text: "PIN", messageId: now.messages[chat.id]![0]!.id });
    expect(now.drafts[chat.id]).toBe("half typed");
    await there.ws.send(chat.id, "still removed?");
    expect(textOf(there.requests[0])).not.toContain("FILE TEXT");
    expect(textOf(there.requests[0])).toContain("PIN");
  });
  it("importing where the project already exists adds a copy and changes nothing old", async () => {
    const { ws, storage, p, chat } = await filled();
    const text = JSON.stringify(await projectExport(storage, p.id));
    await ws.importData(text);
    expect(ws.get().projects).toHaveLength(2);
    expect((await storage.loadChat(chat.id)).messages).toHaveLength(2);
  });
  it("also reads a file from Export all data", async () => {
    const { storage } = await filled();
    const there = await setup();
    expect(await there.ws.importData(JSON.stringify(await storage.exportAll()))).toMatchObject({ projects: 1, chats: 2 });
  });
  it.each([["not JSON", "hello"], ["another app's file", '{"a":1}'], ["a damaged file", '{"app":"Syntavi","version":2,"projects":[{"id":5}],"chats":[]}'], ["nothing inside", '{"app":"Syntavi","version":2,"projects":[],"chats":[]}'], ["a newer version", '{"app":"Syntavi","version":99,"projects":[],"chats":[]}']])("refuses %s and changes nothing", async (_n, text) => {
    const { ws } = await setup();
    await expect(ws.importData(text)).rejects.toThrow(/file/i);
    expect(ws.get().projects).toEqual([]);
  });
  it("drops items that point at chats or projects not in the file", () => {
    const pin = { id: "x", scope: "project:someone-else", text: "t", messageId: null, createdAt: 1 };
    const changes = readImport(JSON.stringify({ app: "Syntavi", version: 2, projects: [{ id: "p", name: "P", instructions: "", createdAt: 1 }], chats: [], pins: [pin] }));
    expect(changes.pins).toEqual([]);
  });
  it("an answer cut off at export time arrives as incomplete", async () => {
    const { storage, p } = await filled();
    const data = await projectExport(storage, p.id);
    const text = JSON.stringify(data).replaceAll('"status":"complete"', '"status":"streaming"');
    expect(readImport(text).messages!.find((m) => m.role === "assistant")!.status).toBe("incomplete");
  });
});
