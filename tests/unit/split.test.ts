import { describe, expect, it } from "vitest";
import { mergeParts, planSplit, splitPrompt } from "@/lib/split";
import { answer, failing, hanging, MODELS, setup, textOf, type Script } from "./helpers";

const titles = (text: string) => splitPrompt(text)?.map((p) => p.text) ?? null;

describe("cutting a prompt into parts", () => {
  it("splits a list, and gives every part the introduction", () => {
    const parts = splitPrompt("I'm making a weather app in Python.\n1. Write the code that reads the temperature\n2. Write a short poem for the home page\n3. Explain what humidity means")!;
    expect(parts.map((p) => p.text)).toEqual(["Write the code that reads the temperature", "Write a short poem for the home page", "Explain what humidity means"]);
    for (const p of parts) expect(p.shared).toBe("I'm making a weather app in Python.");
  });
  it("splits separate requests written as sentences", () => {
    expect(titles("Explain photosynthesis. Solve 3x + 5 = 20. Write a haiku about snow.")).toEqual(["Explain photosynthesis.", "Solve 3x + 5 = 20.", "Write a haiku about snow."]);
    expect(titles("Explain gravity to a kid and write a quiz about planets")).toEqual(["Explain gravity to a kid", "write a quiz about planets"]);
  });
  it("keeps steps together when one needs the other's result", () => {
    expect(titles("Write a story about a fox, then translate it into Spanish")).toBeNull();
    expect(titles("Write a story about a fox. Then make it shorter. Also solve 2x = 10.")).toEqual(["Write a story about a fox. Then make it shorter.", "Also solve 2x = 10."]);
  });
  it("splits tasks that share a topic, and tells each one what \"it\" means", () => {
    const parts = splitPrompt("Explain photosynthesis, then write a haiku about it, and make a 3 question quiz")!;
    expect(parts.map((p) => p.text)).toEqual(["Explain photosynthesis", "write a haiku about it", "make a 3 question quiz"]);
    expect(parts[0]!.shared).toBe("");
    expect(parts[1]!.shared).toContain("Explain photosynthesis");
    expect(parts[1]!.title).toBe("Write a haiku about it");
    expect(titles("Explain gravity. Write a poem about it. Make a quiz about it.")).toHaveLength(3);
    // A poem about a story needs the story, not only its topic.
    expect(titles("Write a story about a fox and write a poem about it")).toBeNull();
    expect(titles("Explain gravity, then translate it into Spanish")).toBeNull();
  });
  it("splits a list written with commas, but not one task with several verbs", () => {
    expect(titles("Explain gravity, write a haiku about snow, and make a quiz about planets")).toEqual(["Explain gravity", "write a haiku about snow", "make a quiz about planets"]);
    for (const text of ["Explain how to plan and write an essay", "Teach me to find and fix a bug", "Help me plan, draft, and write an essay"]) expect(titles(text)).toBeNull();
  });
  it("keeps the person's own words when tasks stay together", () => {
    expect(titles("Write a story about a fox, then translate it into Spanish. Solve 2x = 10.")).toEqual(["Write a story about a fox, then translate it into Spanish.", "Solve 2x = 10."]);
  });
  it("leaves single requests, chat, and code alone", () => {
    for (const text of ["hi", "Explain gravity", "I like dogs. They are nice.", "", "Fix this:\n```js\n// write a loop. explain it. solve x.\n```", "Compare cats and dogs"]) expect(titles(text)).toBeNull();
  });
  it("keeps extra details with the request they follow", () => {
    expect(titles("Write a poem about rain. It should rhyme. Explain what a noun is.")).toEqual(["Write a poem about rain. It should rhyme.", "Explain what a noun is."]);
  });
  it("never makes more than 5 parts, loses text, or freezes on huge input", () => {
    const many = Array.from({ length: 9 }, (_, i) => `${i + 1}. Explain topic number ${i}`).join("\n");
    const parts = splitPrompt(many)!;
    expect(parts).toHaveLength(5);
    for (let i = 0; i < 9; i++) expect(parts.map((p) => p.text).join("\n")).toContain(`topic number ${i}`);
    const start = performance.now();
    splitPrompt("write a thing and ".repeat(20_000));
    splitPrompt("x".repeat(300_000));
    expect(performance.now() - start).toBeLessThan(300);
  });
});

it("joins answers in order, and says the same paragraph only once", () => {
  const text = mergeParts([{ title: "One", content: "A long shared paragraph that both of them wrote.\n\nfirst" }, { title: "Two", content: "second\n\nA long shared paragraph that both of them wrote." }, { title: "Empty", content: "" }]);
  expect(text).toBe("## One\n\nA long shared paragraph that both of them wrote.\n\nfirst\n\n## Two\n\nsecond");
});

const PROMPT = "I'm in 10th grade.\n1. Explain photosynthesis\n2. Solve 3x + 5 = 20\n3. Write a haiku about snow";
const ready = async () => {
  const t = await setup();
  t.net.models = MODELS.map((m, i) => ({ ...m, provider: `Company ${i}` }));
  await t.ws.loadModels();
  const chat = await t.ws.createChat(null);
  return { ...t, chat, reply: () => t.ws.get().messages[chat.id]!.at(-1)! };
};

describe("sending a split prompt", () => {
  it("makes one request per part, each with the shared text and only its own task", async () => {
    const { ws, requests, chat, reply, storage } = await ready();
    expect(await ws.sendSplit(chat.id, PROMPT)).toBeNull();
    expect(requests).toHaveLength(3);
    for (const r of requests) expect(textOf(r)).toContain("I'm in 10th grade.");
    expect(textOf(requests[0])).not.toContain("haiku");
    expect(new Set(requests.map((r) => r.requestId)).size).toBe(3);
    expect(new Set(requests.map((r) => r.modelId)).size).toBeGreaterThan(1);
    expect(reply()).toMatchObject({ status: "complete", parts: [{ status: "complete" }, { status: "complete" }, { status: "complete" }] });
    expect(ws.get().messages[chat.id]).toHaveLength(2);
    expect(await storage.loadUsage()).toHaveLength(3);
  });
  it("reports the tokens honestly, compared with sending everything to each model", async () => {
    const { ws, chat, reply, requests } = await ready();
    await ws.sendSplit(chat.id, PROMPT);
    const { split } = reply();
    const sent = requests.reduce((n, r) => n + r.messages.reduce((k, m) => k + Math.ceil(m.content.length / 4), 0), 0);
    expect(split!.sentTokens).toBe(sent);
    expect(split!.models).toBe(new Set(requests.map((r) => r.modelId)).size);
    expect(split!.everyModelTokens).toBe(split!.oneModelTokens * split!.models);
  });
  it("in a long chat, all parts together cost about as much as one normal message", async () => {
    const { ws, net, chat, reply } = await ready();
    net.script = answer("filler words about nothing special ".repeat(250));
    for (let i = 0; i < 8; i++) await ws.send(chat.id, `hello number ${i}`);
    await ws.sendSplit(chat.id, PROMPT);
    const { split } = reply();
    expect(split!.oneModelTokens).toBeGreaterThan(5_000);
    expect(split!.sentTokens).toBeLessThan(split!.oneModelTokens * 1.35);
    expect(split!.sentTokens).toBeLessThan(split!.everyModelTokens);
  });
  it("one part failing keeps the others, and only that part is asked again", async () => {
    const { ws, net, requests, chat, reply } = await ready();
    const bad: Script = failing("model_down");
    net.script = (r, s) => (textOf(r).includes("haiku") ? bad(r, s) : answer("fine")(r, s));
    await ws.sendSplit(chat.id, PROMPT);
    expect(reply().parts!.map((p) => p.status)).toEqual(["complete", "complete", "incomplete"]);
    expect(reply().status).toBe("incomplete");
    expect(requests).toHaveLength(3);
    net.script = answer("snow falls");
    await ws.retryPart(chat.id, reply().id, 2, "a");
    expect(requests).toHaveLength(4);
    expect(requests[3]!.modelId).toBe("a");
    expect(reply()).toMatchObject({ status: "complete" });
    expect(reply().content).toContain("snow falls");
    expect(reply().content.match(/fine/g)!.length).toBeGreaterThan(0);
  });
  it("stop ends every part and keeps what arrived", async () => {
    const { ws, net, chat, reply } = await ready();
    net.script = hanging("half");
    const sending = ws.sendSplit(chat.id, PROMPT);
    await new Promise((r) => setTimeout(r, 80));
    ws.stop(chat.id);
    await sending;
    expect(reply().status).toBe("incomplete");
    expect(reply().parts!.every((p) => p.status === "incomplete" && p.content === "half")).toBe(true);
  });
  it("checks the spending limit for all parts before sending any", async () => {
    const { ws, net, requests, chat, storage } = await ready();
    net.models = [{ id: "demo/coder", name: "Paid", provider: "P", contextTokens: 100_000, free: false }];
    await ws.loadModels();
    await ws.updateSettings({ autoPaid: true, monthlyLimit: 0.026 });
    expect(await ws.sendSplit(chat.id, PROMPT)).toMatch(/spending limit/);
    expect(requests).toHaveLength(0);
    expect((await storage.loadUsage()).reduce((n, u) => n + (u.cost ?? 0), 0)).toBe(0);
  });
  it("never uses a blocked company, and uses the model a person picks for a part", async () => {
    const { ws, requests } = await ready();
    const p = await ws.createProject("P");
    await ws.saveProject(p.id, { blockedProviders: ["Company 0"] });
    const chat = await ws.createChat(p.id);
    await ws.sendSplit(chat.id, PROMPT, { 1: "c" });
    expect(requests.map((r) => r.modelId)).not.toContain("a");
    expect(requests[1]!.modelId).toBe("c");
  });
  it("later messages see the joined answer like any other", async () => {
    const { ws, requests, chat } = await ready();
    await ws.sendSplit(chat.id, PROMPT);
    await ws.send(chat.id, "thanks");
    expect(textOf(requests.at(-1))).toContain("## Explain photosynthesis");
  });
  it("gives each task to a model that is good at it, using different companies when they are as good", async () => {
    const { ws, net } = await setup();
    const model = (id: string, provider: string) => ({ id, name: id, provider, contextTokens: 100_000, free: true });
    net.models = [model("demo/quick", "A"), model("demo/thinker", "B"), model("demo/tiny", "C")];
    await ws.loadModels();
    const chat = await ws.createChat(null);
    const plan = planSplit(ws.get(), chat, PROMPT, [])!;
    expect(plan.parts[1]!.planned.model!.id).toBe("demo/thinker");
    expect(plan.models).toBe(3);
  });
  it("the preview says exactly what will be sent", async () => {
    const { ws, chat, requests } = await ready();
    const plan = planSplit(ws.get(), chat, PROMPT, [])!;
    await ws.sendSplit(chat.id, PROMPT);
    expect(requests.map((r) => r.modelId)).toEqual(plan.parts.map((p) => p.planned.ok && p.planned.model.id));
  });
});
