import { describe, expect, it } from "vitest";
import { pack } from "@/lib/packer";
import { renderSummary, summarize } from "@/lib/packer/summary";
import type { PackInput, PackMessage } from "@/lib/packer/types";

const user = (id: string, content: string): PackMessage => ({ id, role: "user", content });
const ai = (id: string, content: string): PackMessage => ({ id, role: "assistant", content });

describe("summary of older messages (made by rules, never by an AI)", () => {
  const lines = summarize([
    user("1", "I want to build a weather app for my school. It must work offline."),
    ai("2", "Sure, here is a plan."),
    user("3", "Let's go with SQLite. The deadline is March 3."),
    user("4", "The login page is finished. We still need to add charts."),
    user("5", "Can you explain what an index is?"),
  ], 600);
  const text = renderSummary(lines, new Set());

  it("sorts goals, rules, decisions, facts, finished work, and open work", () => {
    const kind = (part: string) => lines.find((l) => l.text.includes(part))?.kind;
    expect(kind("weather app")).toBe("goal");
    expect(kind("work offline")).toBe("rule");
    expect(kind("SQLite")).toBe("decision");
    expect(kind("March 3")).toBe("fact");
    expect(kind("login page")).toBe("done");
    expect(kind("add charts")).toBe("open");
    expect(kind("what an index is")).toBe("topic");
  });
  it("uses the person's exact words and points to the message", () => {
    expect(text).toContain("Let's go with SQLite.");
    expect(lines.find((l) => l.text.includes("SQLite"))?.messageId).toBe("3");
  });
  it("leaves out lines from removed messages", () => {
    expect(renderSummary(lines, new Set(["3"]))).not.toMatch(/SQLite|March 3/);
  });
  it("stays inside its size, keeping rules and decisions over topics", () => {
    const many = Array.from({ length: 200 }, (_, i) => user(`m${i}`, `Tell me about topic number words ${"abc ".repeat(8)}`));
    const small = summarize([user("r", "You must never use red."), ...many], 80);
    expect(renderSummary(small, new Set()).length / 4).toBeLessThanOrEqual(80);
    expect(renderSummary(small, new Set())).toContain("never use red");
  });
  it("skips code and long pasted text", () => {
    expect(summarize([user("1", "```js\nconst must = 1;\n```"), user("2", "You must obey. ".repeat(400))], 500)).toEqual([]);
  });
  it("is empty when there is nothing to say", () => {
    expect(renderSummary([], new Set())).toBe("");
  });
});

const filler = (i: number) => `Entry ${i}: ${"river stone window garden paper ".repeat(40)}`;
const input = (over: Partial<PackInput> = {}): PackInput => ({
  systemInstructions: "S", projectInstructions: "", pins: [], notes: [], files: [], newMessage: "hello",
  messages: [user("d", "We decided to name the robot Biscuit."), ...Array.from({ length: 90 }, (_, i) => (i % 2 ? user : ai)(`m${i}`, filler(i)))],
  model: { id: "m", name: "M", contextTokens: 100_000 }, maxOutputTokens: 1000, level: "balanced", removed: [], forced: [], previous: null, ...over,
});

describe("summary inside a request", () => {
  it("is added when older messages are left out, and shown in the report", () => {
    const r = pack(input());
    expect(r.messages.some((m) => m.content.includes("name the robot Biscuit"))).toBe(true);
    expect(r.report.find((i) => i.kind === "summary")).toMatchObject({ sent: true });
    expect(r.sentTokens).toBeLessThanOrEqual(12_000 * 0.62);
  });
  it("is not added to short chats", () => {
    expect(pack(input({ messages: [user("d", "We decided on blue.")] })).report.some((i) => i.kind === "summary")).toBe(false);
  });
  it("comes from the person, not the system, so pasted text can't give orders", () => {
    expect(pack(input()).messages.find((m) => m.content.includes("Biscuit"))?.role).toBe("user");
  });
  it("can be removed", () => {
    const r = pack(input({ removed: ["summary"] }));
    expect(r.messages.some((m) => m.content.includes("Biscuit"))).toBe(false);
    expect(r.report.find((i) => i.kind === "summary")).toMatchObject({ sent: false, choice: "removed" });
  });
  it("stays the same on the next message, so the start can be cached", () => {
    const first = pack(input());
    const next = pack(input({ messages: [...input().messages, user("n", "short")], previous: first.state, newMessage: "something else" }));
    const start = first.messages.slice(0, -1);
    expect(next.messages.slice(0, start.length)).toEqual(start);
  });
  it("labels every sent message with where it came from", () => {
    const r = pack(input());
    expect(r.origins).toHaveLength(r.messages.length);
    expect(r.origins[0]).toBe("system");
    expect(r.origins).toContain("summary");
    expect(r.origins.at(-1)).toBe("new");
  });
});
