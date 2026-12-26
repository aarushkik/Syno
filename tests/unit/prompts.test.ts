import { describe, expect, it } from "vitest";
import { fillPrompt, matchPrompts, STARTERS } from "@/lib/app/prompts";
import { previewPage } from "@/lib/app/preview";
import { setup } from "./helpers";

describe("saved prompts", () => {
  it("opens with / at the start only, and searches names and text", () => {
    const all = STARTERS;
    expect(matchPrompts("/", all)).toHaveLength(all.length);
    expect(matchPrompts("/summ", all)!.map((p) => p.name)).toEqual(expect.arrayContaining(["Summarize"]));
    for (const text of ["", "hello /summ", "/two\nlines", "/usr/bin/env is a path"]) expect(matchPrompts(text, all)).toBeNull();
    expect(matchPrompts("/zzzz", all)).toEqual([]);
  });
  it("marks the first blank to fill in", () => {
    expect(fillPrompt("Explain [topic] to [who]")).toEqual({ text: "Explain [topic] to [who]", from: 8, to: 15 });
    expect(fillPrompt("No blanks")).toEqual({ text: "No blanks", from: 9, to: 9 });
  });
  it("can be added, changed, and deleted, and survive a refresh", async () => {
    const { ws, name } = await setup();
    const p = await ws.savePrompt({ name: "Lab report", text: "Check my lab report: [paste]" });
    await ws.savePrompt({ ...p, name: "Lab check" });
    expect((await setup(name)).ws.get().settings.prompts).toMatchObject([{ name: "Lab check" }]);
    await ws.deletePrompt(p.id);
    expect(ws.get().settings.prompts).toEqual([]);
  });
});

describe("previewing a page a model wrote", () => {
  it("blocks every way to reach the internet, even if the code brings its own rules", () => {
    const page = previewPage("html", `<html><head><meta http-equiv="Content-Security-Policy" content="default-src *"></head><body>Hi</body></html>`)!;
    expect(page.indexOf("default-src 'none'")).toBeLessThan(page.indexOf("default-src *"));
    expect(page).toContain("Hi");
    expect(page).not.toMatch(/connect-src [^;]*(?:\*|http)/);
  });
  it("wraps SVG, and ignores other code", () => {
    expect(previewPage("svg", "<svg></svg>")).toContain("<svg>");
    expect(previewPage("js", "alert(1)")).toBeNull();
    expect(previewPage(undefined, "<b>x</b>")).toBeNull();
  });
});

it("starred chats stay starred after a refresh", async () => {
  const { ws, name } = await setup();
  const chat = await ws.createChat(null);
  await ws.starChat(chat.id, true);
  expect((await setup(name)).ws.get().chats[0]!.starred).toBe(true);
});
