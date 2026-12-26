import type { ModelInfo } from "@/lib/contract";
import { planRequest, rankFor, type Planned } from "@/lib/app/request";
import type { State } from "@/lib/app/workspace";
import type { Chat, Message } from "@/lib/storage/types";

// Cuts one prompt into separate tasks, so each can go to the model that suits it. Plain rules, no AI.
// When it isn't clear that the tasks are separate, the prompt stays whole.

export type PromptPart = { title: string; text: string; /** Background every part needs. */ shared: string };
const MAX_PARTS = 5;
/** Splitting is for typed requests. Anything longer is mostly pasted text. */
const MAX_LENGTH = 12_000;

const VERBS = "write|make|create|build|explain|describe|summari[sz]e|solve|calculate|compute|find|list|give|compare|translate|draft|design|plan|fix|debug|prove|suggest|outline|analy[sz]e|teach|tell|show|generate|rewrite|proofread|quiz|brainstorm|recommend|research|convert";
const LEAD = "(?:(?:please|also|then|next|finally|lastly|and|can you|could you|would you|i(?:'d| would) like you to|i (?:want|need) you to|help me)[, ]+){0,3}";
const ASK = new RegExp(`^${LEAD}(?:${VERBS})\\b`, "i");
/** A second request inside one sentence, like "explain X and write Y". */
const JOINED = new RegExp(`(?:,|;)?\\s+(?:and then|and also|and|then|also)\\s+(?=(?:please )?(?:${VERBS})\\s)|,\\s+(?=(?:${VERBS})\\s+(?:(?:an?|the|me|some|my|one|two|three|four|five|how|what|why)\\b|\\d))`, "i");
/** "How to plan and write", or "plan, draft, and write": one task with several verbs. */
const VERB_LIST = new RegExp(`\\b(?:to|can|should|must) (?:${VERBS})\\b|^(?:${VERBS})(?:, (?:${VERBS}))*$`, "i");
/** Asks for facts, so a later "it" means the topic and not the answer. */
const TOPIC = new RegExp(`^${LEAD}(?:explain|describe|teach|tell|research|summari[sz]e)\\b`, "i");
const ABOUT_IT = /\b(?:about|on) (?:it|this|that|them|these|those)\b/i;
/** "Make a 3 question quiz" doesn't say what it is about. */
const NO_TOPIC = /\b(?:quiz|poem|haiku|song|story|essay|summary|examples?|questions|flashcards|diagram|joke)[.!?]*$/i;
/** Words near the start that point back at an earlier result. */
const POINTS_BACK = /\b(?:it|its|that|them|those|these|this|the (?:result|answer|code|story|poem|essay|text|above|same))\b/i;
const LEADING = new RegExp(`^${LEAD}`, "i");
const LIST_ITEM = /^\s{0,3}(?:\d{1,2}[.)]|[-*•])\s+(.+)$/;

const isAsk = (s: string) => ASK.test(s) || (/[?？]\s*$/.test(s) && s.split(/\s+/).length > 2);
const needsEarlier = (s: string) => POINTS_BACK.test(s.split(/\s+/).slice(0, 9).join(" "));
type Task = { text: string; /** The words that joined it to the task before. */ join: string; /** The earlier task that says what "it" is. */ about?: string };

function titleOf(text: string): string {
  const clean = text.replace(LEADING, "").replace(/\s+/g, " ").replace(/[.:;,!?\s]+$/, "");
  const words = clean.split(" ");
  const short = words.slice(0, 8).join(" ").slice(0, 60);
  return (short.charAt(0).toUpperCase() + short.slice(1) || "Part") + (words.length > 8 ? "…" : "");
}

/** The separate tasks in a prompt, or null when it is better sent whole. */
export function splitPrompt(text: string): PromptPart[] | null {
  // Code can contain anything, so a prompt with code is left alone.
  if (text.length > MAX_LENGTH || text.includes("```")) return null;
  const lines = text.split("\n");
  const items = lines.flatMap((line, i) => (LIST_ITEM.test(line) ? [i] : []));
  const shared: string[] = [];
  let tasks: Task[] = [];

  if (items.length >= 2) {
    shared.push(lines.slice(0, items[0]).join("\n").trim());
    items.forEach((at, i) => {
      const block = lines.slice(at, items[i + 1] ?? lines.length);
      // After the last item, an empty line ends the list. What follows is for everyone.
      const end = i === items.length - 1 ? block.findIndex((l) => !l.trim()) : -1;
      if (end > 0) shared.push(block.slice(end).join("\n").trim());
      tasks.push({ join: "\n", text: [LIST_ITEM.exec(block[0]!)![1]!, ...(end > 0 ? block.slice(1, end) : block.slice(1))].join("\n").trim() });
    });
    // A list of things, like groceries, isn't a list of tasks.
    if (tasks.filter((t) => isAsk(t.text)).length < tasks.length / 2) return null;
  } else {
    for (const sentence of text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean)) {
      let rest = sentence;
      let join = " ";
      for (let i = 0; i < MAX_PARTS && isAsk(rest); i++) {
        const cut = JOINED.exec(rest);
        if (!cut) break;
        const first = rest.slice(0, cut.index);
        if (VERB_LIST.test(first.replace(LEADING, ""))) break;
        tasks.push({ text: first, join });
        join = cut[0];
        rest = rest.slice(cut.index + cut[0].length);
      }
      if (isAsk(rest)) tasks.push({ text: rest, join });
      else if (tasks.length) tasks[tasks.length - 1]!.text += join + rest;
      else shared.push(rest);
    }
  }
  // A task that builds on the one before has to stay with it. One that only needs the topic is told the topic.
  let topic: string | undefined;
  tasks = tasks.reduce<Task[]>((list, task) => {
    const sameTopic = topic !== undefined && (ABOUT_IT.test(task.text) || NO_TOPIC.test(task.text));
    if (list.length && needsEarlier(sameTopic ? task.text.replace(ABOUT_IT, "") : task.text)) list[list.length - 1]!.text += task.join + task.text;
    else {
      list.push(sameTopic ? { ...task, about: topic! } : { ...task });
      if (!sameTopic) topic = TOPIC.test(task.text) ? task.text : undefined;
    }
    return list;
  }, []);
  if (tasks.length > MAX_PARTS) {
    const rest = tasks.slice(MAX_PARTS - 1);
    const about = rest.find((t) => t.about)?.about;
    tasks = [...tasks.slice(0, MAX_PARTS - 1), { text: rest.map((t) => t.text).join("\n"), join: "\n", ...(about ? { about } : {}) }];
  }
  if (tasks.length < 2 || tasks.some((t) => t.text.split(/\s+/).length < 2)) return null;
  const background = shared.filter(Boolean).join("\n\n");
  return tasks.map(({ text: task, about }) => ({
    title: titleOf(task), text: task,
    shared: [background, about ? `Someone else is answering this part, so use it only to know the topic: "${about}"` : ""].filter(Boolean).join("\n\n"),
  }));
}

export type SplitPlan = {
  parts: (PromptPart & { planned: Planned })[];
  /** Set when a part can't be sent. */
  problem: string | null;
  /** Estimates. */
  sentTokens: number;
  oneModelTokens: number;
  everyModelTokens: number;
  /** How many different models are used. */
  models: number;
};

const PART_RULE = "This is one part of a bigger request. Answer only this part, with no greeting.";

/** What one part would send to one model. */
export const planPart = (state: State, chat: Chat, part: Pick<PromptPart, "text" | "shared">, history: Message[], modelId: string, of: number): Planned =>
  planRequest(state, chat, part.shared ? `${part.shared}\n\n${part.text}` : part.text, history, modelId, { rule: PART_RULE, topic: part.text, of });

/** Chooses a model for each part and works out exactly what would be sent. Null when there is nothing to split. */
export function planSplit(state: State, chat: Chat, text: string, history: Message[], picks: Record<number, string> = {}): SplitPlan | null {
  const cut = splitPrompt(text);
  if (!cut || !state.models?.length) return null;
  // The task with the clearest best model chooses first, so math goes to the math model before the rest are spread out.
  const used = new Set<string>();
  const chosen = new Map<number, string>();
  const ranked = cut.map((part, i) => ({ i, list: rankFor(state, chat, part.text, history) }));
  const lead = ({ list }: (typeof ranked)[number]) => (list[0]?.score ?? 0) - (list[1]?.score ?? 0);
  for (const { i, list } of ranked.sort((a, b) => lead(b) - lead(a) || a.i - b.i)) {
    const model = state.models.find((m) => m.id === picks[i]) ?? bestFor(list, used);
    if (!model) continue;
    chosen.set(i, model.id);
    used.add(model.provider);
  }
  const parts = cut.map((part, i) => {
    const model = picks[i] ?? chosen.get(i);
    const planned: Planned = model ? planPart(state, chat, part, history, model, cut.length)
      : { ok: false, problem: "There is no AI to pick for one of the parts. Choose one, or send the prompt whole." };
    return { ...part, planned };
  });
  const models = new Set(parts.flatMap((p) => (p.planned.model ? [p.planned.model.id] : [])));
  const [first] = models;
  const whole = first ? planRequest(state, chat, text, history, first).packed : undefined;
  // The fair comparison is a normal message, which is already trimmed. Not the whole chat.
  const oneModelTokens = whole?.sentTokens ?? 0;
  const failed = parts.find((p) => !p.planned.ok)?.planned;
  return {
    parts, problem: failed && !failed.ok ? failed.problem : null,
    sentTokens: parts.reduce((n, p) => n + (p.planned.packed?.sentTokens ?? 0), 0),
    oneModelTokens, everyModelTokens: oneModelTokens * models.size, models: models.size,
  };
}

/** The best model, or one from a company not used yet when it is nearly as good. */
function bestFor(ranked: { model: ModelInfo; score: number }[], used: Set<string>): ModelInfo | undefined {
  const top = ranked[0];
  if (!top) return undefined;
  return (ranked.find((r) => !used.has(r.model.provider) && top.score - r.score < 3.5) ?? top).model;
}

/** Joins the answers under headings. A longer paragraph that two parts share is kept once. */
export function mergeParts(parts: { title: string; content: string }[]): string {
  const seen = new Set<string>();
  return parts.flatMap(({ title, content }) => {
    const text = content.split(/\n{2,}(?![^`]*```)/).filter((p) => {
      const key = p.trim();
      if (key.length < 40 || key.includes("```")) return true;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).join("\n\n").trim();
    return text ? [`## ${title}\n\n${text}`] : [];
  }).join("\n\n");
}
