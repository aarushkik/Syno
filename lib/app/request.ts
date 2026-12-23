import type { ModelInfo } from "@/lib/contract";
import { pack } from "@/lib/packer";
import type { PackMessage, PackResult } from "@/lib/packer/types";
import type { AnswerLength, Chat, Message, Scope } from "@/lib/storage/types";
import type { State } from "./workspace";

const LENGTHS: Record<AnswerLength, { tokens: number; rule: string }> = {
  short: { tokens: 600, rule: "Keep answers short: a few sentences unless more is truly needed." },
  normal: { tokens: 1_500, rule: "Give answers of a normal length." },
  detailed: { tokens: 4_000, rule: "Give detailed answers with explanations and examples." },
};

const BASIC_INSTRUCTIONS =
  "You are a helpful assistant in Syntavi, an app where people switch between AI models during one chat. Earlier answers may have been written by a different model. Say so when you are not sure of something.";

export const scopeOf = (chat: Chat): Scope => (chat.projectId ? `project:${chat.projectId}` : `chat:${chat.id}`);

export const answerTokens = (model: ModelInfo, length: AnswerLength) =>
  Math.min(LENGTHS[length].tokens, Math.floor(model.contextTokens / 4));

/** Messages the AI may see. Replaced tries and empty answers are left out. */
export const sendable = (messages: Message[]): PackMessage[] =>
  messages
    .filter((m) => !m.superseded && m.content)
    .map((m) => ({ id: m.id, role: m.role, content: m.content, incomplete: m.role === "assistant" && m.status !== "complete" }));

/**
 * Works out what would be sent. The "What gets sent" panel and the send button both use this,
 * so the panel always matches the real request.
 */
export function buildPack(state: State, chat: Chat, model: ModelInfo, text: string, history: Message[]): PackResult {
  const scope = scopeOf(chat);
  return pack({
    systemInstructions: `${BASIC_INSTRUCTIONS} ${LENGTHS[state.settings.answerLength].rule}`,
    projectInstructions: state.projects.find((p) => p.id === chat.projectId)?.instructions ?? "",
    pins: state.pins[scope] ?? [],
    notes: (state.notes[scope] ?? []).filter((n) => !n.done && n.text.trim()),
    files: state.files[scope] ?? [],
    messages: sendable(history),
    newMessage: text,
    model,
    maxOutputTokens: answerTokens(model, state.settings.answerLength),
    level: state.settings.level,
    removed: chat.removed,
    forced: chat.forced,
    previous: chat.packState,
  });
}
