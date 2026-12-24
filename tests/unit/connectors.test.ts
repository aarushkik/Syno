import { afterEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { CONNECTORS } from "@/lib/connectors";
import { github } from "@/lib/connectors/github";
import { setup, textOf } from "./helpers";

const signal = new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

describe.each(CONNECTORS.map((c) => [c.name, c] as const))("%s follows the connector interface", (_name, c) => {
  it("describes itself, including what it can read", () => {
    expect(c.id).toMatch(/^[a-z-]+$/);
    expect(c.reads.length).toBeGreaterThan(0);
    expect(["sample", "live"]).toContain(c.kind);
  });
  if (c.kind === "sample") it("has sample items that can be searched and opened", async () => {
    const items = await c.search("", {}, signal);
    expect(items.length).toBeGreaterThan(1);
    expect((await c.search("zzzz-nothing", {}, signal))).toEqual([]);
    const opened = await c.open(items[0]!.id, {}, signal);
    expect(opened.name).toMatch(/\.(md|txt|csv|json)$/);
    expect(opened.text).toMatch(/sample/i);
  });
});

it("ids are unique, and no connector file contains a key", () => {
  expect(new Set(CONNECTORS.map((c) => c.id)).size).toBe(CONNECTORS.length);
  for (const f of readdirSync("lib/connectors")) expect(readFileSync(`lib/connectors/${f}`, "utf8")).not.toMatch(/(?:sk-|ghp_|xox[bp]-|AIza|secret_)[\w-]{8,}|client_?secret/i);
});

describe("GitHub (public projects, no key)", () => {
  const reply = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  it("understands a name or a link, and refuses anything else", () => {
    const check = (repo: string) => github.checkSetup!({ repo });
    expect(check("vercel/next.js")).toBeNull();
    expect(check("https://github.com/vercel/next.js/tree/main")).toBeNull();
    for (const bad of ["", "vercel", "../../etc", "a/b?x=1#y z", "https://evil.com/a/b"]) expect(check(bad)).toMatch(/owner\/project/);
  });
  it("lists readable files and opens one, only ever talking to GitHub", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      urls.push(url);
      expect(new Headers(init?.headers).has("authorization")).toBe(false);
      if (url.includes("/git/trees/")) return reply({ tree: [{ path: "README.md", type: "blob", size: 20 }, { path: "src/app.ts", type: "blob", size: 30 }, { path: "logo.png", type: "blob", size: 9 }, { path: "big.json", type: "blob", size: 9_000_000 }, { path: "src", type: "tree" }] });
      return reply("# Hello");
    });
    const items = await github.search("app", { repo: "o/r" }, signal);
    expect(items.map((i) => i.title)).toEqual(["src/app.ts"]);
    expect((await github.search("", { repo: "o/r" }, signal)).map((i) => i.title)).toEqual(["README.md", "src/app.ts"]);
    expect(await github.open("README.md", { repo: "o/r" }, signal)).toEqual({ name: "README.md", text: "# Hello" });
    for (const u of urls) expect(new URL(u).host).toMatch(/^(api\.github\.com|raw\.githubusercontent\.com)$/);
  });
  it.each([[404, /private|find/i], [403, /limit|later/i], [500, /GitHub/]])("explains a %i error", async (status, message) => {
    vi.stubGlobal("fetch", async () => reply({}, status));
    await expect(github.search("", { repo: `o/r${status}` }, signal)).rejects.toThrow(message);
  });
});

it("an attached item becomes a file with its source, and follows the same privacy rules", async () => {
  const { ws, requests } = await setup();
  const chat = await ws.createChat(null);
  const sample = CONNECTORS.find((c) => c.kind === "sample")!;
  await ws.connect(sample.id, {});
  const [item] = await sample.search("", {}, signal);
  const file = await ws.attachItem(ws.scopeOf(chat.id), sample.id, item!.id);
  expect(file.source).toMatchObject({ connector: sample.id, item: item!.id });
  await ws.send(chat.id, "what does it say?");
  expect(textOf(requests[0])).toContain(file.text.slice(0, 40));
  await ws.updateFile({ ...file, private: true });
  await ws.send(chat.id, "and now?");
  expect(requests[1]!.messages.at(-2)!.content).not.toContain(file.text.slice(0, 40));
  await ws.disconnect(sample.id);
  await expect(ws.attachItem(ws.scopeOf(chat.id), sample.id, item!.id)).rejects.toThrow(/connect/i);
});
