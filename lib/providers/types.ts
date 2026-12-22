import type { ChatEvent, ChatRequest, ModelInfo, Status } from "@/lib/contract";

/** Everything the website needs from an AI connection. Runs on the server only. */
export interface Provider {
  listModels(): Promise<ModelInfo[]>;
  getStatus(): Promise<Status>;
  /**
   * Makes exactly one AI request. Yields any number of "text" events, then exactly
   * one "done" or "error". Must stop promptly when `signal` aborts.
   */
  chat(request: ChatRequest, signal: AbortSignal): AsyncIterable<ChatEvent>;
}
