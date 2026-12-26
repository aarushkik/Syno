import { describe, expect, it } from "vitest";
import type { ChatErrorCode, ModelInfo } from "@/lib/contract";
import { AUTO } from "@/lib/router";
import { setup, type Script } from "./helpers";

const model = (id: string, provider: string, more: Partial<ModelInfo> = {}): ModelInfo => ({ id, name: id, provider, contextTokens: 100_000, free: true, ...more });
/** The first request fails, and the rest work. */
const firstFails = (code: ChatErrorCode, text = "half"): Script => {
  let n = 0;
  return async function* (r) {
    if (n++) { yield { type: "text", text: "finished" }; yield { type: "done", modelId: r.modelId }; return; }
    if (text) yield { type: "text", text };
    yield { type: "error", code, message: "x" };
  };
};
async function auto(code: ChatErrorCode, models = [model("a", "One"), model("a2", "One"), model("b", "Two")], text?: string) {
  const s = await setup();
  s.net.models = models;
  await s.ws.loadModels();
  const chat = await s.ws.createChat(null);
  await s.ws.setModel(chat.id, AUTO);
  s.net.script = firstFails(code, text);
  return { ...s, chat, answers: () => s.ws.get().messages[chat.id]!.filter((m) => m.role === "assistant") };
}

describe("another AI finishing when one stops", () => {
  for (const code of ["daily_limit", "rate_limit", "model_down"] as const)
    it(`happens by itself with “Pick for me” after ${code}, once, at a different company`, async () => {
      const { ws, chat, requests, answers } = await auto(code);
      expect(await ws.send(chat.id, "hello")).toBeNull();
      expect(requests).toHaveLength(2);
      const [cut, done] = answers();
      expect(cut).toMatchObject({ content: "half", status: "incomplete" });
      expect(done).toMatchObject({ content: "finished", status: "complete", handover: { because: code, from: cut!.modelName } });
      expect(new Set([cut!.modelId, done!.modelId]).has("b")).toBe(true);
      expect(done!.parentId).toBe(cut!.parentId);
      expect(ws.get().messages[chat.id]!.filter((m) => m.role === "user")).toHaveLength(1);
      expect(ws.get().chats.find((c) => c.id === chat.id)!.modelId).toBe(AUTO);
      expect(ws.get().running[chat.id]).toBeUndefined();
    });

  it("never happens because an AI declined, or when trying elsewhere can't help", async () => {
    for (const code of ["refused", "network", "not_connected", "unknown"] as const) {
      const { ws, chat, requests } = await auto(code);
      await ws.send(chat.id, "hello");
      expect(requests, code).toHaveLength(1);
    }
  });

  it("does not happen when a person chose the AI, or turned it off", async () => {
    const picked = await auto("model_down");
    await picked.ws.setModel(picked.chat.id, "a");
    await picked.ws.send(picked.chat.id, "hello");
    expect(picked.requests).toHaveLength(1);
    const off = await auto("model_down");
    await off.ws.updateSettings({ takeOver: false });
    await off.ws.send(off.chat.id, "hello");
    expect(off.requests).toHaveLength(1);
  });

  it("tries only one more AI, and keeps the error if that fails too", async () => {
    const { ws, net, chat, requests, answers } = await auto("model_down");
    net.script = async function* () { yield { type: "error", code: "model_down", message: "x" }; };
    expect(await ws.send(chat.id, "hello")).toBeNull();
    expect(requests).toHaveLength(2);
    expect(answers().at(-1)!.error!.code).toBe("model_down");
  });

  it("never spends money or uses a blocked company without permission", async () => {
    const paid = await auto("model_down", [model("a", "One"), model("p", "Two", { free: false })]);
    await paid.ws.send(paid.chat.id, "hello");
    expect(paid.requests).toHaveLength(1);
    const { ws, requests } = await auto("model_down", [model("a", "One"), model("b", "Two")]);
    const project = await ws.createProject("P");
    await ws.saveProject(project.id, { blockedProviders: ["Two"] });
    const inside = await ws.createChat(project.id);
    await ws.setModel(inside.id, AUTO);
    await ws.send(inside.id, "hello");
    expect(requests).toHaveLength(1);
  });

  it("needs an AI with more room when the chat was too long", async () => {
    const same = await auto("too_long", [model("a", "One"), model("b", "Two")]);
    await same.ws.send(same.chat.id, "hello");
    expect(same.requests).toHaveLength(1);
    const bigger = await auto("too_long", [model("a", "One"), model("b", "Two", { contextTokens: 900_000 })]);
    await bigger.ws.send(bigger.chat.id, "hello");
    // Whichever was tried first, only a bigger one may follow.
    const sizes = bigger.requests.map((r) => (r.modelId === "b" ? 900_000 : 100_000));
    expect(sizes.length === 1 || sizes[1]! > sizes[0]!).toBe(true);
  });

  it("stops when the person presses Stop", async () => {
    const { ws, net, chat, requests } = await auto("model_down");
    net.script = async function* () { ws.stop(chat.id); yield { type: "error", code: "model_down", message: "x" }; };
    await ws.send(chat.id, "hello");
    expect(requests).toHaveLength(1);
  });
});
