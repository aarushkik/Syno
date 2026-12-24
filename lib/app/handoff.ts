import { pack } from "@/lib/packer";
import { estimateTokens } from "@/lib/packer/tokens";
import type { Chat } from "@/lib/storage/types";
import { activePath } from "./tree";
import { scopeOf, sendable } from "./request";
import type { State } from "./workspace";

export type HandoffSize = "short" | "medium" | "full";
const MEDIUM_TOKENS = 6_000;

export type Handoff = {
  text: string;
  /** An estimate. */
  tokens: number;
  /** Files left out because they are blocked from at least one model. */
  heldBack: string[];
};

/**
 * Writes the chat as text to paste into any other AI. Makes no AI request.
 * The packer chooses what goes in, so removed items stay out here too.
 */
export function buildHandoff(state: State, chat: Chat, size: HandoffSize, draft: string): Handoff {
  const scope = scopeOf(chat);
  const project = state.projects.find((p) => p.id === chat.projectId);
  const all = activePath(state.messages[chat.id] ?? [], chat.choices);
  const names = new Map(all.map((m) => [m.id, m.modelName]));
  const removed = new Set(chat.removed);
  const history = sendable(all);
  // We can't know which AI this will be pasted into, so a file blocked from any model stays out.
  const files = state.files[scope] ?? [];
  const heldBack = files.filter((f) => f.blockedModels.length || f.private).map((f) => f.name);
  const question = draft.trim();

  const choose = (limit: number, messages: typeof history, withFiles: boolean) => pack({
    systemInstructions: "", projectInstructions: project?.instructions ?? "",
    pins: state.pins[scope] ?? [], notes: (state.notes[scope] ?? []).filter((n) => !n.done && n.text.trim()),
    messages, files: withFiles ? files.filter((f) => !f.blockedModels.length && !f.private) : [],
    newMessage: question, query: question || (history.findLast((m) => m.role === "user" && !removed.has(m.id))?.content ?? ""),
    model: { id: "handoff", name: "another AI", contextTokens: Infinity }, maxOutputTokens: 0, level: "max", limit,
    removed: chat.removed, forced: chat.forced, previous: null,
  });
  const lastTurn = history.filter((m) => !removed.has(m.id)).slice(-2);
  let packed = size === "medium" ? choose(MEDIUM_TOKENS, history, true) : size === "full" ? choose(Infinity, history, true) : choose(Infinity, lastTurn, false);
  // Notes and pins always go in, even when they alone pass the medium limit.
  if (!packed.ok) packed = choose(Infinity, lastTurn, false);

  const parts = [
    `I'm continuing a chat that I started in another AI app. Please read all of this first. ${question ? "Then answer my question at the end." : "Then tell me you're ready for my next question."}`,
  ];
  if (project) parts.push(`Project: ${project.name}`);
  let inChat = false;
  packed.messages.forEach(({ role, content }, i) => {
    const origin = packed.origins[i]!;
    if (origin === "new") return;
    if (origin === "system") return void parts.push(content);
    if (origin === "summary") return void parts.push(`=== Summary of older messages ===\n${content}`);
    if (origin === "background") return void parts.push(content.replace("Background for my next message. ", "=== Background ===\n"));
    if (!inChat) parts.push("=== The chat so far ===");
    inChat = true;
    if (origin === "note") return void parts.push(content);
    const name = names.get(origin);
    parts.push(`${role === "user" ? "Me" : name ? `AI (${name})` : "AI"}:\n${content}`);
  });
  if (question) parts.push(`=== My question ===\n${question}`);
  const text = parts.join("\n\n");
  return { text, tokens: estimateTokens(text), heldBack };
}
