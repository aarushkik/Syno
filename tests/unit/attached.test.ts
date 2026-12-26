import { describe, expect, it, vi } from "vitest";
import { attachedTo, filesToReadWhole } from "@/lib/app/attached";
import type { StoredFile } from "@/lib/storage/types";
import { setup, textOf } from "./helpers";

const file = (name: string, createdAt: number) => ({ id: name, name, createdAt }) as StoredFile;
const essay = Array.from({ length: 1500 }, (_, i) => `Paragraph ${i}: the river towns traded grain and copper, number ${i}.`).join("\n\n");

describe("files attached to a message", () => {
  it("are the ones added after the message before it", () => {
    const files = [file("old.md", 5), file("first.md", 12), file("second.md", 30)];
    expect(attachedTo(files, { createdAt: 10 }, undefined, 20).map((f) => f.name)).toEqual(["first.md"]);
    expect(attachedTo(files, { createdAt: 10 }, { createdAt: 20 }).map((f) => f.name)).toEqual(["second.md"]);
  });
  it("a request about the whole file reads the one it names, or the newest", () => {
    const files = [file("history.md", 1), file("biology.md", 2)];
    expect(filesToReadWhole(files, "Summarize history.md", [])).toEqual(["history.md"]);
    expect(filesToReadWhole(files, "what's the main idea?", [])).toEqual(["biology.md"]);
    expect(filesToReadWhole(files, "When is the test?", [])).toEqual([]);
  });
});

describe("sending with a file", () => {
  it("'summarize this' reads the start and the end of a long file, and a question reads only what matches", async () => {
    const { ws, requests } = await setup();
    await ws.loadModels();
    const chat = await ws.createChat(null);
    await ws.addFile(`chat:${chat.id}`, "essay.txt", essay);
    await ws.send(chat.id, "Summarize this");
    expect(textOf(requests[0])).toContain("Paragraph 0:");
    expect(textOf(requests[0])).toContain("Paragraph 1499:");
    await ws.send(chat.id, "What does paragraph 712 say?");
    expect(textOf(requests[1])).toContain("Paragraph 712:");
    expect(textOf(requests[1]).length).toBeLessThan(textOf(requests[0]).length);
  });
  it("a file that was just attached is read even when no word matches", async () => {
    const { ws, requests } = await setup();
    await ws.loadModels();
    const chat = await ws.createChat(null);
    await ws.addFile(`chat:${chat.id}`, "essay.txt", essay);
    await ws.send(chat.id, "check my spelling please");
    expect(textOf(requests[0])).toContain("Paragraph 1499:");
  });
  it("files added in the same moment keep their order after the site is opened again", async () => {
    const { ws, name } = await setup();
    const chat = await ws.createChat(null);
    vi.spyOn(Date, "now").mockReturnValue(Date.now());
    const names = Array.from({ length: 12 }, (_, i) => `part-${i}.txt`);
    for (const n of names) await ws.addFile(`chat:${chat.id}`, n, n);
    vi.restoreAllMocks();
    const again = await setup(name);
    await again.ws.openChat(chat.id);
    expect(again.ws.get().files[`chat:${chat.id}`]!.map((f) => f.name)).toEqual(names);
  });
});
