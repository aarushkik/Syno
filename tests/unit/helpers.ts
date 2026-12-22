import "fake-indexeddb/auto";
import type { ChatEvent, ChatRequest, ModelInfo } from "@/lib/contract";
import type { Api } from "@/lib/client/api";
import { createIndexedDbStorage } from "@/lib/storage/indexeddb";
import { createWorkspace } from "@/lib/app/workspace";

export const MODELS: ModelInfo[] = ["a", "b", "c"].map((id) => ({ id, name: `Model ${id.toUpperCase()}`, provider: "Demo", contextTokens: 100_000, free: true }));
export type Script = (request: ChatRequest, signal: AbortSignal) => AsyncIterable<ChatEvent>;

export const answer = (text = "ok"): Script => async function* (r) {
  yield { type: "text", text };
  yield { type: "done", modelId: r.modelId };
};
export const failing = (code: "network" | "refused" | "model_down", text = ""): Script => async function* () {
  if (text) yield { type: "text", text };
  yield { type: "error", code, message: "x" };
};
/** Sends some text, then waits until cancelled. */
export const hanging = (text = "part"): Script => async function* (_r, signal) {
  if (text) yield { type: "text", text };
  await new Promise<void>((r) => signal.addEventListener("abort", () => r()));
};

/** A real workspace on a real (in-memory) IndexedDB. Only the network is scripted. */
export async function setup(name: string = crypto.randomUUID()) {
  const requests: ChatRequest[] = [];
  const net = { script: answer() as Script };
  const api: Api = {
    getModels: async () => MODELS,
    getStatus: async () => ({ connected: true, messagesLeft: null, dailyLimit: null }),
    chat: (request, signal) => {
      requests.push(structuredClone(request));
      return net.script(request, signal);
    },
  };
  const storage = createIndexedDbStorage(name);
  const ws = createWorkspace(storage, api);
  await ws.start();
  return { ws, storage, requests, net, name };
}
export const textOf = (r: ChatRequest | undefined) => (r?.messages ?? []).map((m) => m.content).join("\n");
