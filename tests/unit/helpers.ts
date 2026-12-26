import "fake-indexeddb/auto";
import type { ChatEvent, ChatRequest, ModelInfo } from "@/lib/contract";
import type { Api } from "@/lib/client/api";
import { createIndexedDbStorage } from "@/lib/storage/indexeddb";
import { createLocks, type Locks } from "@/lib/app/locks";
import { createWorkspace } from "@/lib/app/workspace";

export const MODELS: ModelInfo[] = ["a", "b", "c"].map((id) => ({ id, name: `Model ${id.toUpperCase()}`, provider: "Demo", contextTokens: 100_000, free: true }));
/** A paid model with a known price ($2 in, $10 out per million) and one without a price. */
export const PAID: ModelInfo = { id: "demo/coder", name: "Paid", provider: "PaidCo", contextTokens: 100_000, free: false };
export const NO_PRICE: ModelInfo = { ...PAID, id: "mystery", name: "Mystery" };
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

/** Locks shared by the open tabs of one browser. Tabs that were closed don't hold any. */
export function memoryLocks(): Locks {
  const held = new Map<string, Promise<void>>();
  return createLocks({
    async request(name: string, options: { ifAvailable?: boolean }, run: (lock: unknown) => Promise<void>) {
      if (options.ifAvailable && held.has(name)) return run(null);
      while (held.has(name)) await held.get(name);
      const running = run({}).finally(() => held.delete(name));
      held.set(name, running.catch(() => {}));
      return running;
    },
  });
}

/** A real workspace on a real (in-memory) IndexedDB. Only the network is scripted. */
export async function setup(name: string = crypto.randomUUID(), locks: Locks = memoryLocks()) {
  const requests: ChatRequest[] = [];
  const net = { script: answer() as Script, models: MODELS };
  const api: Api = {
    getModels: async () => net.models,
    getStatus: async () => ({ connected: true, messagesLeft: null, dailyLimit: null }),
    chat: (request, signal) => {
      requests.push(structuredClone(request));
      return net.script(request, signal);
    },
  };
  const storage = createIndexedDbStorage(name);
  const ws = createWorkspace(storage, api, locks);
  await ws.start();
  // Most tests are about one known model. Auto, the default, has its own tests.
  if (ws.get().settings.defaultModelId === null) await ws.updateSettings({ defaultModelId: "a" });
  return { ws, storage, requests, net, name, locks };
}
export const textOf = (r: ChatRequest | undefined) => (r?.messages ?? []).map((m) => m.content).join("\n");
