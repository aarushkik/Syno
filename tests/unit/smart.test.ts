import { describe, expect, it } from "vitest";
import { followUps } from "@/lib/app/follow-ups";
import { isFestive } from "@/lib/app/season";
import { normalizeMath } from "@/lib/app/math";
import { summarize } from "@/lib/packer/summary";
import { classify } from "@/lib/router";
import { pickSkill, SKILLS } from "@/lib/skills";
import { setup, textOf } from "./helpers";

describe("choosing a skill", () => {
  it.each([
    ["Why does this crash? TypeError: x is undefined", "debug"], ["Write a function that sorts names", "code"],
    ["Solve 3x + 5 = 20", "math"], ["Quiz me on chapter 4", "quiz"], ["Should schools ban phones? Give pros and cons", "debate"],
    ["Help me write an essay about Gatsby", "writing"], ["Make a study plan for this week", "plan"],
    ["Explain how volcanoes form", "tutor"], ["What happens in the mitochondria?", "tutor"], ["Find sources about sleep and memory", "research"],
  ])("%s -> %s", (text, id) => expect(pickSkill(text, "auto")?.id).toBe(id));
  it("leaves simple messages alone", () => {
    for (const text of ["hi", "thanks!", "ok", "", "The sky is nice today"]) expect(pickSkill(text, "auto")).toBeNull();
  });
  it("respects the person's choice", () => {
    expect(pickSkill("Quiz me", "off")).toBeNull();
    expect(pickSkill("hi", "tutor")?.id).toBe("tutor");
    expect(pickSkill("hi", "deleted-skill")).toBeNull();
  });
  it("skills stay short, and never claim work that wasn't done", () => {
    for (const s of SKILLS) expect(s.instructions.length / 4).toBeLessThan(120);
    expect(SKILLS.find((s) => s.id === "debug")!.instructions).toMatch(/not.*tested/i);
    expect(SKILLS.find((s) => s.id === "research")!.instructions).toMatch(/never invent/i);
  });
});

it("huge pasted text never freezes the page", () => {
  for (const text of ["x".repeat(300_000), "a ".repeat(150_000), "1 ".repeat(150_000), "def a".repeat(60_000)]) {
    const start = performance.now();
    pickSkill(text, "auto");
    classify(text, 0);
    normalizeMath("$" + text);
    summarize([{ id: "a", role: "user", content: text.slice(0, 2_400) }], 500);
    expect(performance.now() - start).toBeLessThan(200);
  }
});

describe("skills in a request", () => {
  it("go near the end, so the start stays the same for caching", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.send(chat.id, "hi");
    await ws.send(chat.id, "Quiz me on cells");
    const last = requests[1]!.messages;
    expect(last[0]).toEqual(requests[0]!.messages[0]);
    expect(last.at(-2)!.content).toContain(SKILLS.find((s) => s.id === "quiz")!.instructions);
    expect(textOf(requests[0])).not.toMatch(/Skill for this message/);
    expect(ws.get().messages[chat.id]!.at(-1)!.skill).toBe("Quiz me");
  });
  it("can be turned off for a chat, and one message is still one request", async () => {
    const { ws, requests } = await setup();
    const chat = await ws.createChat(null);
    await ws.setSkill(chat.id, "off");
    await ws.send(chat.id, "Quiz me on cells");
    expect(textOf(requests[0])).not.toMatch(/Skill for this message/);
    expect(requests).toHaveLength(1);
  });
});

it("follow-up ideas fit the kind of answer, and are never repeated", () => {
  expect(followUps("Quiz me", "Question 1").join()).toMatch(/hint|harder/i);
  expect(followUps(undefined, "```js\n1\n```").join()).toMatch(/line|test/i);
  for (const skill of [undefined, ...SKILLS.map((s) => s.name)]) {
    const ideas = followUps(skill, "text");
    expect(ideas).toHaveLength(3);
    expect(new Set(ideas).size).toBe(3);
  }
});

it("the holiday look shows from December 1 to January 1 only", () => {
  const on = (m: number, d: number) => isFestive(new Date(2026, m - 1, d, 12));
  expect([on(11, 30), on(12, 1), on(12, 25), on(12, 31), on(1, 1), on(1, 2), on(7, 4)]).toEqual([false, true, true, true, true, false, false]);
});

it("finds unfinished to-dos across projects, but not archived ones", async () => {
  const { ws } = await setup();
  const a = await ws.createProject("A");
  const b = await ws.createProject("B");
  await ws.addNote(`project:${a.id}`, "todo", "open one");
  const done = await ws.addNote(`project:${a.id}`, "todo", "done one");
  await ws.saveNote({ ...done, done: true });
  await ws.addNote(`project:${a.id}`, "goal", "a goal");
  await ws.addNote(`project:${b.id}`, "todo", "hidden");
  await ws.archiveProject(b.id, true);
  expect((await ws.loadTodos()).map((t) => t.text)).toEqual(["open one"]);
});
