import type { ChatEvent, ChatRequest, ModelInfo, Status } from "@/lib/contract";
import { chatEventSchema, modelInfoSchema, statusSchema } from "@/lib/validate";

export interface Api {
  getModels(): Promise<ModelInfo[]>;
  getStatus(): Promise<Status>;
  /** Makes one request. Always ends with "done" or "error", unless cancelled. */
  chat(request: ChatRequest, signal: AbortSignal): AsyncIterable<ChatEvent>;
}

const getJson = async (url: string): Promise<unknown> => {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
};

const failed = (code: "network" | "unknown", message: string): ChatEvent => ({ type: "error", code, message });

function parse(line: string): ChatEvent | null {
  try {
    return chatEventSchema.parse(JSON.parse(line));
  } catch {
    return null;
  }
}

export const api: Api = {
  getModels: async () => modelInfoSchema.array().parse(await getJson("/api/models")),
  getStatus: async () => statusSchema.parse(await getJson("/api/status")),

  async *chat(request, signal) {
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
        signal,
      });
      const reader = res.body?.getReader();
      if (!reader) return yield failed("network", "The server sent no answer.");
      const decoder = new TextDecoder();
      let waiting = "";
      for (;;) {
        const { done, value } = await reader.read();
        waiting += done ? decoder.decode() : decoder.decode(value, { stream: true });
        const lines = waiting.split("\n");
        waiting = done ? "" : lines.pop()!;
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = parse(line);
          if (!event) {
            void reader.cancel().catch(() => {});
            return yield failed("unknown", "The server sent something unreadable.");
          }
          yield event;
          if (event.type !== "text") return;
        }
        if (done) return yield failed("network", "The connection closed before the answer finished.");
      }
    } catch {
      if (!signal.aborted) yield failed("network", "Couldn't reach the server.");
    }
  },
};
