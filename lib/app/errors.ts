import type { ChatErrorCode, ModelInfo } from "@/lib/contract";
import type { Message } from "@/lib/storage/types";

type Help = { title: string; next: string; retry: boolean; otherModel: boolean };

const HELP: Record<ChatErrorCode, Help> = {
  daily_limit: { title: "You've used all of today's messages.", next: "Wait until tomorrow, or try another model. Some models share the same daily limit, so it may not help.", retry: false, otherModel: true },
  rate_limit: { title: "Too many messages in a short time.", next: "Wait a little, then try again, or continue with another model.", retry: true, otherModel: true },
  not_connected: { title: "No AI account is connected.", next: "Connect your AI account, then try again.", retry: true, otherModel: false },
  too_long: { title: "This request is too big for the model.", next: "Remove something in “What gets sent”, choose a stronger saving level in Settings, or use a model with more room.", retry: true, otherModel: true },
  model_down: { title: "This model isn't working right now.", next: "Try again later, or continue with another model.", retry: true, otherModel: true },
  refused: { title: "The model declined to answer this.", next: "Try asking in a different way, or ask about something else.", retry: false, otherModel: false },
  network: { title: "The connection dropped.", next: "Check your internet connection, then try again.", retry: true, otherModel: false },
  unknown: { title: "Something went wrong.", next: "Try again. If it keeps happening, reload the page. Your chat is saved.", retry: true, otherModel: false },
};

export function errorHelp(error: NonNullable<Message["error"]>): Help {
  const help = HELP[error.code];
  if (error.retryAfterSeconds === undefined) return help;
  return { ...help, next: `Wait about ${Math.ceil(error.retryAfterSeconds)} seconds, then try again${help.otherModel ? ", or continue with another model" : ""}.` };
}

/** Up to two other models to offer. For "too long", only ones with more room. */
export function otherModels(models: ModelInfo[], modelId: string | undefined, code: ChatErrorCode): ModelInfo[] {
  const current = models.find((m) => m.id === modelId);
  return models
    .filter((m) => m.id !== modelId && (code !== "too_long" || m.contextTokens > (current?.contextTokens ?? 0)))
    .slice(0, 2);
}
