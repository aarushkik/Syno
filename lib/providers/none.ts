import type { Provider } from "./types";

/** Used when the demo is turned off and no real AI is connected. */
export const noProvider: Provider = {
  async listModels() {
    return [];
  },
  async getStatus() {
    return { connected: false, messagesLeft: null, dailyLimit: null };
  },
  async *chat() {
    yield { type: "error", code: "not_connected", message: "No AI is connected." };
  },
};
