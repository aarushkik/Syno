import { describe, expect, it } from "vitest";
import { buildHandoff, type HandoffSize } from "@/lib/app/handoff";
import { answer, setup } from "./helpers";

const SIZES: HandoffSize[] = ["short", "medium", "full"];
const MUST = ["Project rule: be kind", "Finish  the *report*", "Use metric", "Call the lab", "PINNED  words"];

async function longChat() {
  const t = await setup();
  const { ws, net } = t;
  const p = await ws.createProject("Bio", MUST[0]!);
  const scope = `project:${p.id}` as const;
  await ws.addNote(scope, "goal", MUST[1]!);
  await ws.addNote(scope, "decision", MUST[2]!);
  await ws.addNote(scope, "todo", MUST[3]!);
  const done = await ws.addNote(scope, "todo", "DONE-ALREADY");
  await ws.saveNote({ ...done, done: true });
  const chat = await ws.createChat(p.id);
  await ws.addPin(chat.id, MUST[4]!, null);
  net.script = answer("filler words here ".repeat(150));
  await ws.send(chat.id, "The locker code is 24-7-31");
  await ws.send(chat.id, "REMOVE-ME");
  for (let i = 0; i < 14; i++) await ws.send(chat.id, `question ${i}`);
  const text = (size: HandoffSize, draft = "") => buildHandoff(ws.get(), ws.get().chats.find((c) => c.id === chat.id)!, size, draft);
  return { ...t, chat, scope, text };
}

describe("handoff", () => {
  it("every size has instructions, notes, and pins word for word, and no finished to-dos", async () => {
    const { text } = await longChat();
    for (const size of SIZES) {
      for (const must of MUST) expect(text(size).text).toContain(must);
      expect(text(size).text).not.toContain("DONE-ALREADY");
    }
  });
  it("short has only the last question and answer; medium is limited; full has everything", async () => {
    const { text } = await longChat();
    const [s, m, f] = SIZES.map((size) => text(size));
    expect(s!.text).toContain("question 13");
    expect(s!.text).not.toContain("question 12");
    expect(m!.tokens).toBeLessThan(6_500);
    expect(m!.text).toContain("question 12");
    for (let i = 0; i < 14; i++) expect(f!.text).toContain(`question ${i}`);
    expect(s!.tokens).toBeLessThan(m!.tokens);
    expect(m!.tokens).toBeLessThan(f!.tokens);
  });
  it("medium finds an old fact that matches the question being typed, and ends with that question", async () => {
    const { text } = await longChat();
    const { text: t } = text("medium", "what was my locker code?");
    expect(t).toContain("24-7-31");
    expect(t.trimEnd().endsWith("what was my locker code?")).toBe(true);
  });
  it("names the AI that wrote each answer", async () => {
    const { text } = await longChat();
    expect(text("short").text).toContain("AI (Model A):");
  });
  it("never includes removed messages, or files that are blocked from any model", async () => {
    const { ws, chat, scope, text } = await longChat();
    const message = ws.get().messages[chat.id]!.find((m) => m.content === "REMOVE-ME")!;
    await ws.setChoice(chat.id, message.id, "removed");
    const file = await ws.addFile(scope, "s.txt", "BLOCKED-FILE");
    await ws.addFile(scope, "ok.txt", "FINE-FILE");
    await ws.updateFile({ ...file, blockedModels: ["c"] });
    for (const size of SIZES) expect(text(size, "remove file").text).not.toMatch(/REMOVE-ME|BLOCKED-FILE/);
    expect(text("full").text).toContain("FINE-FILE");
    expect(text("full").heldBack).toEqual(["s.txt"]);
  });
  it("names the right AI even when a long message is only sent in part", async () => {
    const { ws, net } = await setup();
    const chat = await ws.createChat(null);
    await ws.setModel(chat.id, "b");
    net.script = answer("filler text about nothing. ".repeat(1500) + "The zebra is Milo. " + "more filler text. ".repeat(900));
    await ws.send(chat.id, "hello");
    await ws.setModel(chat.id, "a");
    for (let i = 0; i < 4; i++) {
      net.script = answer(`short reply ${i}`);
      await ws.send(chat.id, `next ${i}`);
    }
    const { text } = buildHandoff(ws.get(), ws.get().chats[0]!, "medium", "zebra name?");
    expect(text).toContain("Milo");
    expect(text).not.toContain("AI (Model B):\nshort reply");
    expect(text.match(/AI \(Model A\):\nshort reply/g)).toHaveLength(4);
  });
  it("works on an empty chat and makes no AI request", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    for (const size of SIZES) expect(buildHandoff(ws.get(), chat, size, "hello?").text).toContain("hello?");
    expect(requests).toHaveLength(0);
  });
  it("still works when the pins are bigger than the medium limit", async () => {
    const { ws } = await setup();
    const chat = await ws.createChat(null);
    await ws.addPin(chat.id, "x".repeat(60_000), null);
    expect(buildHandoff(ws.get(), chat, "medium", "").text).toContain("x".repeat(60_000));
  });
});

describe("paste answer back", () => {
  it("saves the question and answer with the AI's name, without an AI request", async () => {
    const { ws, requests, storage } = await setup();
    const chat = await ws.createChat(null);
    await ws.setDraft(chat.id, "why?");
    expect(await ws.pasteAnswer(chat.id, { question: "why?", answer: "Because.", aiName: " ChatGPT " })).toBeNull();
    expect((await storage.loadChat(chat.id))).toMatchObject({ draft: "", messages: [{ role: "user", content: "why?" }, { role: "assistant", content: "Because.", modelName: "ChatGPT", status: "complete" }] });
    expect(ws.get().chats[0]?.title).toBe("why?");
    expect(requests).toHaveLength(0);
    await ws.send(chat.id, "more");
    expect(requests[0]!.messages.map((m) => m.content)).toContain("Because.");
  });
  it("needs an answer and a name, and the question is optional", async () => {
    const { ws } = await setup();
    const chat = await ws.createChat(null);
    expect(await ws.pasteAnswer(chat.id, { question: "", answer: " ", aiName: "X" })).toMatch(/answer/);
    expect(await ws.pasteAnswer(chat.id, { question: "", answer: "A", aiName: " " })).toMatch(/name/);
    await ws.pasteAnswer(chat.id, { question: "", answer: "A", aiName: "X" });
    expect(ws.get().messages[chat.id]).toHaveLength(1);
  });
});
