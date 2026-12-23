import { describe, expect, it } from "vitest";
import { answer, hanging, setup, textOf } from "./helpers";

const settle = () => new Promise((r) => setTimeout(r, 80));

/** Two tabs of the same browser, both showing the same chat in the same project. */
async function twoTabs() {
  const a = await setup();
  const project = await a.ws.createProject("P");
  const chat = await a.ws.createChat(project.id);
  const b = await setup(a.name, a.locks);
  await b.ws.openChat(chat.id);
  return { a, b, chat, project };
}

describe("two open tabs", () => {
  it("each tab shows what the other one did", async () => {
    const { a, b, chat, project } = await twoTabs();
    await a.ws.send(chat.id, "from A");
    await a.ws.addPin(chat.id, "pin from A", null);
    await a.ws.saveProject(project.id, { instructions: "new rules" });
    const other = await a.ws.createChat(null);
    await settle();
    const s = b.ws.get();
    expect(s.messages[chat.id]?.map((m) => m.content)).toEqual(["from A", "ok"]);
    expect(s.pins[`project:${project.id}`]?.[0]?.text).toBe("pin from A");
    expect(s.projects[0]?.instructions).toBe("new rules");
    expect(s.chats.some((c) => c.id === other.id)).toBe(true);
  });
  it("changes to different parts made at the same moment are both kept", async () => {
    const { a, b, chat, project } = await twoTabs();
    await Promise.all([
      a.ws.renameChat(chat.id, "New name"), b.ws.setModel(chat.id, "c"),
      a.ws.saveProject(project.id, { name: "Renamed" }), b.ws.saveProject(project.id, { instructions: "Rules" }),
      a.ws.updateSettings({ level: "max" }), b.ws.updateSettings({ theme: "dark" }),
    ]);
    const saved = await a.storage.loadWorkspace();
    expect(saved.chats[0]).toMatchObject({ title: "New name", modelId: "c" });
    expect(saved.projects[0]).toMatchObject({ name: "Renamed", instructions: "Rules" });
    expect(saved.settings).toMatchObject({ level: "max", theme: "dark" });
  });
  it("sending from both tabs keeps every message, and the second includes the first", async () => {
    const { a, b, chat } = await twoTabs();
    await a.ws.send(chat.id, "one");
    await b.ws.send(chat.id, "two");
    expect(textOf(b.requests[0])).toContain("one");
    expect((await a.storage.loadChat(chat.id)).messages.map((m) => m.content)).toEqual(["one", "ok", "two", "ok"]);
  });
  it("a second tab can't send into a chat that is still being answered", async () => {
    const { a, b, chat } = await twoTabs();
    a.net.script = hanging("slow");
    const sending = a.ws.send(chat.id, "one");
    await settle();
    expect(await b.ws.send(chat.id, "two")).toMatch(/another tab/);
    expect(b.requests).toHaveLength(0);
    a.ws.stop(chat.id);
    await sending;
    b.net.script = answer();
    expect(await b.ws.send(chat.id, "two")).toBeNull();
  });
  it("an answer still arriving in another tab isn't called incomplete", async () => {
    const { a, b, chat } = await twoTabs();
    a.net.script = hanging("slow");
    const sending = a.ws.send(chat.id, "one");
    await new Promise((r) => setTimeout(r, 600));
    expect(b.ws.get().messages[chat.id]?.[1]).toMatchObject({ content: "slow", status: "streaming" });
    a.ws.stop(chat.id);
    await sending;
    await settle();
    expect(b.ws.get().messages[chat.id]?.[1]?.status).toBe("incomplete");
  });
  it("typing in one tab doesn't replace what is being typed in the other", async () => {
    const { a, b, chat } = await twoTabs();
    await a.ws.setDraft(chat.id, "typed in A");
    await b.ws.setDraft(chat.id, "typed in B");
    await a.ws.renameChat(chat.id, "x");
    await settle();
    expect(a.ws.get().drafts[chat.id]).toBe("typed in A");
    expect(b.ws.get().drafts[chat.id]).toBe("typed in B");
  });
  it("a chat deleted in one tab doesn't come back from the other", async () => {
    const { a, b, chat, project } = await twoTabs();
    a.net.script = hanging("slow");
    const sending = a.ws.send(chat.id, "one");
    await settle();
    await b.ws.deleteProject(project.id);
    await sending;
    await a.ws.saveProject(project.id, { name: "ghost" }).catch(() => {});
    await settle();
    const saved = await a.storage.loadWorkspace();
    expect([saved.chats, saved.projects]).toEqual([[], []]);
    expect((await a.storage.loadChat(chat.id)).messages).toEqual([]);
    expect(a.ws.get().chats).toEqual([]);
  });
});
