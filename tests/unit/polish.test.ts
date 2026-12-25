import { describe, expect, it, vi } from "vitest";
import { attachedTo } from "@/lib/app/attached";
import { forReading } from "@/lib/app/reading";
import { setup } from "./helpers";

describe("text while an answer arrives", () => {
  it("never shows half-finished bold marks", () => {
    expect(forReading("A **black", true)).toBe("A **black**");
    expect(forReading("A **", true)).toBe("A ");
    expect(forReading("A **black** hole", true)).toBe("A **black** hole");
    expect(forReading("**One**\n\nA *", true)).toBe("**One**\n\nA ");
  });
  it("leaves finished text and code alone", () => {
    expect(forReading("2 ** 3", false)).toBe("2 ** 3");
    expect(forReading("```py\nx = 2 ** 3", true)).toBe("```py\nx = 2 ** 3");
  });
  it("shows the Sample label instead of the sentence that says the same", () => {
    expect(forReading("Hi.\n\n*This is a demo answer, written as an example. Claude didn't write it.*", false)).toBe("Hi.");
    expect(forReading("Hi.\n\n*This is an example. Claude didn't write it.*", false)).toBe("Hi.");
    expect(forReading("Hi.\n\n*This is a demo answer, wri", true)).toBe("Hi.");
    expect(forReading("This is a **demo answer**, not a real one.", false)).toBe("This is a **demo answer**, not a real one.");
  });
});

describe("New chat", () => {
  it("opens the empty chat again instead of piling up more", async () => {
    const { ws } = await setup();
    await ws.loadModels();
    const first = await ws.newChat(null);
    expect((await ws.newChat(null)).id).toBe(first.id);
    const project = await ws.createProject("Biology");
    expect((await ws.newChat(project.id)).id).not.toBe(first.id);
    await ws.setDraft(first.id, "half a thought");
    const second = await ws.newChat(null);
    expect(second.id).not.toBe(first.id);
    await ws.send(second.id, "Hello");
    expect((await ws.newChat(null)).id).not.toBe(second.id);
  });
  it("uses the AI chosen in Settings, even when it opens an empty chat again", async () => {
    const { ws } = await setup();
    await ws.loadModels();
    const chat = await ws.newChat(null);
    const id = ws.get().models!.at(-1)!.id;
    await ws.updateSettings({ defaultModelId: id });
    expect(await ws.newChat(null)).toMatchObject({ id: chat.id, modelId: id });
  });
  it("doesn't reuse one that already has a file, a pin, or a setting", async () => {
    const { ws } = await setup();
    await ws.loadModels();
    const a = await ws.newChat(null);
    await ws.addFile(`chat:${a.id}`, "notes.md", "text");
    const b = await ws.newChat(null);
    expect(b.id).not.toBe(a.id);
    await ws.setSkill(b.id, "off");
    expect((await ws.newChat(null)).id).not.toBe(b.id);
  });
});

it("a file already in the project isn't attached to a chat made in the same moment", async () => {
  const { ws } = await setup();
  vi.spyOn(Date, "now").mockReturnValue(1_000);
  const project = await ws.createProject("Biology");
  await ws.addFile(`project:${project.id}`, "cell-notes.md", "Cells.");
  const chat = await ws.createChat(project.id);
  expect(attachedTo(ws.get().files[`project:${project.id}`]!, chat, undefined)).toEqual([]);
  vi.restoreAllMocks();
});
