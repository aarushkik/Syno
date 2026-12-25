import { attachedTo, filesToReadWhole } from "./attached";
import type { ModelInfo } from "@/lib/contract";
import { pack } from "@/lib/packer";
import { estimateTokens } from "@/lib/packer/tokens";
import type { PackExtra, PackFile, PackInput, PackMessage, PackResult } from "@/lib/packer/types";
import { detailsOf } from "@/lib/models/details";
import { AUTO, rankModels } from "@/lib/router";
import { pickSkill } from "@/lib/skills";
import { styleNote, wantsStyle } from "@/lib/style";
import type { AnswerLength, Chat, Message, Scope, StoredFile } from "@/lib/storage/types";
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

/** Private files count as blocked from every model. */
const packFiles = (files: StoredFile[], modelId: string): PackFile[] =>
  files.map((f) => ({ id: f.id, name: f.name, text: f.text, blockedModels: f.private ? [modelId] : f.blockedModels }));

/** Short instructions that fit this one message. */
function extrasFor(state: State, chat: Chat, topic: string, rule?: string): PackExtra[] {
  const { style } = state.settings;
  const skill = pickSkill(topic, chat.skill);
  return [
    ...(skill ? [{ id: "skill", label: `Skill: ${skill.name}`, text: `Skill for this message (${skill.name}): ${skill.instructions}`, reason: "Fits this message. Change it next to the model name." }] : []),
    ...(style && wantsStyle(topic, chat.style) ? [{ id: "style", label: "Your writing style", text: styleNote(style), reason: "You asked for something to be written. Turn it off next to the model name." }] : []),
    ...(rule ? [{ id: "part", label: "Part of a split prompt", text: rule, reason: "Tells the model to answer only its own part." }] : []),
  ];
}

/** For one part of a split prompt: its extra rule, and its own words for choosing a skill and searching. */
export type PartOptions = { rule: string; topic: string; /** How many parts share the usual limit. */ of: number };
/** Every part gets at least this much, so a small share never starves it. */
const PART_MINIMUM = 1_500;

function buildPack(state: State, chat: Chat, model: ModelInfo, text: string, history: Message[], part?: PartOptions): PackResult {
  const scope = scopeOf(chat);
  const files = state.files[scope] ?? [];
  const attached = attachedTo(files, chat, history.at(-1));
  const input = {
    systemInstructions: `${BASIC_INSTRUCTIONS} ${LENGTHS[state.settings.answerLength].rule}`,
    projectInstructions: state.projects.find((p) => p.id === chat.projectId)?.instructions ?? "",
    pins: state.pins[scope] ?? [],
    notes: (state.notes[scope] ?? []).filter((n) => !n.done && n.text.trim()),
    files: packFiles(files, model.id),
    wholeFiles: filesToReadWhole(files, part?.topic ?? text, attached),
    newFiles: attached.map((f) => f.id),
    messages: sendable(history),
    newMessage: text,
    extras: extrasFor(state, chat, part?.topic ?? text, part?.rule),
    model,
    maxOutputTokens: answerTokens(model, state.settings.answerLength),
    level: state.settings.level,
    removed: chat.removed,
    forced: [...chat.forced, ...files.filter((f) => f.pinned).map((f) => f.id)],
    // A part has its own small choice of messages, so it can't reuse the chat's.
    previous: part ? null : chat.packState,
  } satisfies PackInput;
  const whole = pack(input);
  if (!part || !whole.ok) return whole;
  // Parts share one message's worth of room, so splitting doesn't cost more than not splitting.
  const share = pack({ ...input, limit: Math.min(whole.limit, Math.max(PART_MINIMUM, Math.floor(whole.limit / part.of))) });
  return share.ok ? share : whole;
}

export type Planned =
  | { ok: true; model: ModelInfo; packed: PackResult; autoReason?: string }
  | { ok: false; problem: string; model?: ModelInfo; packed?: PackResult };

/** The models Auto may use for a message, best first. */
export function rankFor(state: State, chat: Chat, text: string, history: Message[]) {
  const now = Date.now();
  const models = state.models ?? [];
  return rankModels({
    text, models, detailsOf, preference: state.settings.autoPreference, allowPaid: state.settings.autoPaid,
    blockedProviders: state.projects.find((p) => p.id === chat.projectId)?.blockedProviders ?? [],
    // With a spending limit on, a model whose price isn't known can't be used.
    resting: models.filter((m) => (state.resting[m.id] ?? 0) > now || (state.settings.monthlyLimit !== null && !m.free && !detailsOf(m))).map((m) => m.id),
    historyTokens: history.reduce((n, m) => n + estimateTokens(m.content), 0),
    sendAll: state.settings.level === "off",
    lastModelId: history.findLast((m) => m.modelId)?.modelId ?? null,
  });
}

/**
 * Chooses the model and works out exactly what would be sent. The "What gets sent" panel and the
 * send button both use this, so the panel always matches the real request.
 */
export function planRequest(state: State, chat: Chat, text: string, history: Message[], modelId = chat.modelId, part?: PartOptions): Planned {
  const blockedProviders = state.projects.find((p) => p.id === chat.projectId)?.blockedProviders ?? [];
  const models = state.models ?? [];
  if (modelId !== AUTO) {
    const model = models.find((m) => m.id === modelId);
    if (!model) return { ok: false, problem: "This model isn't available. Pick another model." };
    if (blockedProviders.includes(model.provider)) return { ok: false, problem: `This project blocked ${model.provider}. Pick another model, or change it on the project page.` };
    const packed = buildPack(state, chat, model, text, history, part);
    return packed.ok ? { ok: true, model, packed } : { ok: false, problem: packed.problem ?? "", model, packed };
  }
  const ranked = rankFor(state, chat, text, history);
  let failed: Planned | null = null;
  for (const { model, reason } of ranked) {
    const packed = buildPack(state, chat, model, text, history);
    if (packed.ok) return { ok: true, model, packed, autoReason: reason };
    failed ??= { ok: false, problem: packed.problem ?? "", model, packed };
  }
  return failed ?? { ok: false, problem: `There is no AI to pick for you right now. ${state.settings.autoPaid ? "Choose one yourself, or try again in a few minutes." : "Choose one yourself, or allow paid models in Settings."}` };
}
