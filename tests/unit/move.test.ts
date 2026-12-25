import { describe, expect, it } from "vitest";
import { hanging, setup, textOf } from "./helpers";

describe("moving a chat", () => {
  it("into a project: its pins and files come along, and the project's notes are sent", async () => {
    const { ws, requests, name } = await setup();
    const chat = await ws.createChat(null);
    await ws.addFile(`chat:${chat.id}`, "plan.md", "Water the beans daily.");
    await ws.send(chat.id, "hello");
    await ws.addPin(chat.id, "Budget is $15", null);
    const project = await ws.createProject("Science", "Explain simply.");
    await ws.moveChat(chat.id, project.id);
    await ws.send(chat.id, "beans?");
    for (const words of ["Water the beans", "Budget is $15", "Explain simply."]) expect(textOf(requests[1])).toContain(words);
    // Still true after the site is opened again, and another chat in the project gets them too.
    const again = await setup(name);
    const other = await again.ws.createChat(project.id);
    await again.ws.send(other.id, "beans?");
    expect(textOf(again.requests[0])).toContain("Budget is $15");
    expect(again.ws.get().files[`project:${project.id}`]).toHaveLength(1);
    expect((await again.storage.loadScope(`chat:${chat.id}`)).pins).toEqual([]);
  });
  it("out of a project: the project's files and other pins stay, and pins from this chat come along", async () => {
    const { ws, requests } = await setup();
    const project = await ws.createProject("Science", "Explain simply.");
    const chat = await ws.createChat(project.id);
    await ws.addFile(`project:${project.id}`, "shared.md", "SHARED");
    await ws.send(chat.id, "hello");
    await ws.addPin(chat.id, "FROM CHAT", ws.get().messages[chat.id]![0]!.id);
    await ws.addPin(chat.id, "FROM PROJECT", null);
    await ws.moveChat(chat.id, null);
    await ws.send(chat.id, "again");
    expect(textOf(requests[1])).toContain("FROM CHAT");
    expect(textOf(requests[1])).not.toMatch(/FROM PROJECT|SHARED|Explain simply/);
    expect(ws.get().files[`project:${project.id}`]).toHaveLength(1);
    expect(ws.get().pins[`project:${project.id}`]!.map((p) => p.text)).toEqual(["FROM PROJECT"]);
  });
  it("shows in other open tabs, and waits while an answer is arriving", async () => {
    const a = await setup();
    const project = await a.ws.createProject("P");
    const chat = await a.ws.createChat(null);
    await a.ws.addPin(chat.id, "pin", null);
    const b = await setup(a.name, a.locks);
    await b.ws.openChat(chat.id);
    await a.ws.moveChat(chat.id, project.id);
    await new Promise((r) => setTimeout(r, 80));
    expect(b.ws.get().chats[0]!.projectId).toBe(project.id);
    await b.ws.openChat(chat.id);
    expect(b.ws.get().pins[`project:${project.id}`]).toHaveLength(1);
    expect(b.ws.get().pins[`chat:${chat.id}`]).toEqual([]);
    a.net.script = hanging("half");
    const sending = a.ws.send(chat.id, "hi");
    await new Promise((r) => setTimeout(r, 60));
    await a.ws.moveChat(chat.id, null);
    expect(a.ws.get().chats[0]!.projectId).toBe(project.id);
    a.ws.stop(chat.id);
    await sending;
  });
});
