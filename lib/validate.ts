import { z } from "zod";
import type { ChatErrorCode, ChatEvent, ChatRequest, ModelInfo, Status } from "./contract";

export const ERROR_CODES = [
  "daily_limit", "rate_limit", "not_connected", "too_long", "model_down", "refused", "network", "unknown",
] as const satisfies readonly ChatErrorCode[];

const id = z.string().min(1).max(200);
const count = z.number().int().nonnegative();

export const chatRequestSchema: z.ZodType<ChatRequest> = z.strictObject({
  chatId: id,
  requestId: id,
  modelId: id,
  messages: z
    .array(z.strictObject({ role: z.enum(["system", "user", "assistant"]), content: z.string() }))
    .min(1)
    .max(5_000),
  maxOutputTokens: z.number().int().positive().max(1_000_000),
});

export const chatEventSchema: z.ZodType<ChatEvent> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string() }),
  z.object({ type: z.literal("done"), modelId: id, inputTokens: count.optional(), outputTokens: count.optional() }),
  z.object({
    type: z.literal("error"),
    code: z.enum(ERROR_CODES),
    message: z.string(),
    retryAfterSeconds: z.number().nonnegative().optional(),
  }),
]);

export const modelInfoSchema: z.ZodType<ModelInfo> = z.object({
  id,
  name: z.string().min(1),
  provider: z.string().min(1),
  contextTokens: z.number().int().positive(),
  free: z.boolean(),
});

export const statusSchema: z.ZodType<Status> = z.object({
  connected: z.boolean(),
  messagesLeft: count.nullable(),
  dailyLimit: count.nullable(),
});
