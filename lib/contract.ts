// The agreement between the website and whatever connects to the AIs.
// Change this only after both of us agree.

export type ModelInfo = { id: string; name: string; provider: string; contextTokens: number; free: boolean };

export type ChatRequest = {
  chatId: string;
  requestId: string;
  modelId: string;
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  maxOutputTokens: number;
};

export type ChatErrorCode =
  | "daily_limit"
  | "rate_limit"
  | "not_connected"
  | "too_long"
  | "model_down"
  | "refused"
  | "network"
  | "unknown";

export type ChatEvent =
  | { type: "text"; text: string }
  | { type: "done"; modelId: string; inputTokens?: number; outputTokens?: number }
  | { type: "error"; code: ChatErrorCode; message: string; retryAfterSeconds?: number };

export type Status = { connected: boolean; messagesLeft: number | null; dailyLimit: number | null };
