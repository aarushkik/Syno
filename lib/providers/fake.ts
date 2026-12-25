import type { ChatErrorCode, ChatEvent, ChatRequest, ModelInfo } from "@/lib/contract";
import { estimateTokens } from "@/lib/packer/tokens";
import { sampleAnswer } from "./samples";
import type { Provider } from "./types";

const DAILY_LIMIT = 50;

// A preview of how the site looks with these AIs connected. Nothing here contacts OpenAI, Anthropic, or Google.
// Every id starts with "demo/", which is how the site knows to label the answers as samples.
const MODELS: ModelInfo[] = [
  { id: "demo/quick", name: "ChatGPT", provider: "OpenAI", contextTokens: 32_000, free: true },
  { id: "demo/writer", name: "Stronger ChatGPT", provider: "OpenAI", contextTokens: 200_000, free: false },
  { id: "demo/thinker", name: "Claude", provider: "Anthropic", contextTokens: 128_000, free: true },
  { id: "demo/coder", name: "Stronger Claude", provider: "Anthropic", contextTokens: 200_000, free: false },
  { id: "demo/tiny", name: "Gemini", provider: "Google", contextTokens: 64_000, free: true },
  { id: "demo/max", name: "Stronger Gemini", provider: "Google", contextTokens: 400_000, free: false },
];

const MESSAGES: Record<ChatErrorCode, string> = {
  daily_limit: "Demo: today's messages are used up.",
  rate_limit: "Demo: too many messages in a short time.",
  not_connected: "Demo: no AI account is connected.",
  too_long: "Demo: this request is too big for the model.",
  model_down: "Demo: this model is not working right now.",
  refused: "Demo: the model declined to answer this.",
  network: "Demo: the connection dropped.",
  unknown: "Demo: something went wrong.",
};

const fail = (code: ChatErrorCode): ChatEvent => ({
  type: "error",
  code,
  message: MESSAGES[code],
  ...(code === "rate_limit" ? { retryAfterSeconds: 20 } : {}),
});

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish);
  });

export interface FakeProvider extends Provider {
  /** Developer menu only: makes the next message fail once. */
  failNext(code: ChatErrorCode, afterSomeText: boolean): void;
}

/** An invented AI for trying the website. It never contacts anything. */
export function createFakeProvider({ delayMs = 35, now = Date.now } = {}): FakeProvider {
  let used = 0;
  let day = "";
  let planned: { code: ChatErrorCode; afterSomeText: boolean } | null = null;

  const startNewDay = () => {
    const today = new Date(now()).toISOString().slice(0, 10);
    if (today !== day) {
      day = today;
      used = 0;
    }
  };

  return {
    async listModels() {
      return MODELS;
    },
    async getStatus() {
      startNewDay();
      return { connected: true, messagesLeft: DAILY_LIMIT - used, dailyLimit: DAILY_LIMIT };
    },
    failNext(code, afterSomeText) {
      planned = { code, afterSomeText };
    },
    async *chat(request, signal) {
      startNewDay();
      const failure = planned;
      planned = null;
      if (used >= DAILY_LIMIT) return yield fail("daily_limit");
      if (failure?.code === "not_connected" && !failure.afterSomeText) return yield fail("not_connected");
      // Failed tries count too, because they can with real free accounts.
      used++;
      if (failure && !failure.afterSomeText) return yield fail(failure.code);

      const model = MODELS.find((m) => m.id === request.modelId);
      if (!model) return yield fail("model_down");
      const inputTokens = request.messages.reduce((sum, m) => sum + estimateTokens(m.content), 0);
      if (inputTokens + request.maxOutputTokens > model.contextTokens) return yield fail("too_long");

      const asked = request.messages.findLastIndex((m) => m.role === "user");
      const earlier = request.messages.slice(0, Math.max(0, asked)).filter((m) => m.role !== "system");
      const words = sampleAnswer(model.name, request.messages[asked]?.content ?? "", earlier).match(/\s*\S+/g) ?? [];
      for (const [i, word] of words.entries()) {
        if (failure && i === 8) return yield fail(failure.code);
        await sleep(delayMs, signal);
        if (signal.aborted) return;
        yield { type: "text", text: word };
      }
      yield { type: "done", modelId: model.id, inputTokens, outputTokens: estimateTokens(words.join("")) };
    },
  };
}
