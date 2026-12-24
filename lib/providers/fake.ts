import type { ChatErrorCode, ChatEvent, ChatRequest, ModelInfo } from "@/lib/contract";
import { estimateTokens } from "@/lib/packer/tokens";
import type { Provider } from "./types";

const DAILY_LIMIT = 50;

// Invented models from invented companies. Their prices are in lib/models/details.ts.
const MODELS: ModelInfo[] = [
  { id: "demo/quick", name: "Demo Quick", provider: "Demo Company A", contextTokens: 32_000, free: true },
  { id: "demo/writer", name: "Demo Writer", provider: "Demo Company A", contextTokens: 200_000, free: false },
  { id: "demo/thinker", name: "Demo Thinker", provider: "Demo Company B", contextTokens: 128_000, free: true },
  { id: "demo/coder", name: "Demo Coder", provider: "Demo Company B", contextTokens: 200_000, free: false },
  { id: "demo/tiny", name: "Demo Tiny", provider: "Demo Company C", contextTokens: 8_000, free: true },
  { id: "demo/max", name: "Demo Max", provider: "Demo Company C", contextTokens: 400_000, free: false },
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

function reply(model: ModelInfo, request: ChatRequest, inputTokens: number): string {
  const intro = `This is a **demo answer** from ${model.name}. No real AI was used, so I can't answer your question yet.`;
  const received = `I received ${request.messages.length} piece${request.messages.length === 1 ? "" : "s"} of text, about ${inputTokens.toLocaleString("en-US")} tokens in total.`;
  if (model.id === "demo/tiny") return `${intro}\n\n${received}`;
  if (model.id === "demo/thinker")
    return `${intro}\n\n${received}\n\n### What a longer answer looks like\n\n1. First, a real model would read everything you sent.\n2. Then it would work through the question.\n3. Last, it would write an answer in this space.\n\n| Part | Example |\n| --- | --- |\n| Table | Like this one |\n| List | The steps above |`;
  return `${intro}\n\n${received}\n\nCode will look like this:\n\n\`\`\`js\nconst greeting = "Hello from the demo";\nconsole.log(greeting);\n\`\`\``;
}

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

      const words = reply(model, request, inputTokens).match(/\s*\S+/g) ?? [];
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
