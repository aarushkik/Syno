import { agreedPlan } from "./agreed";
import { estimateTokens } from "./tokens";
import type { PackMessage, SummaryKind, SummaryLine } from "./types";

// Builds a summary with plain rules, so it costs nothing and uses no AI message.
// It copies the person's own sentences instead of rewording them, plus the plans from an AI they said yes to. The rules know English best;
// in other languages it mostly keeps sentences with numbers, plus the first line of each question.

const MAX_SENTENCE = 220;
/** Longer messages are usually pasted text. Those are searched instead. */
const MAX_MESSAGE = 2_500;

const RULES: [SummaryKind, RegExp][] = [
  ["decision", /\b(?:we|i)(?:'ve| have|'ll| will)? (?:decided|chose|agreed|picked|settled|renamed|switched)\b|\blet'?s (?:use|go with|call|stick with|keep)\b|\bgoing with\b|\bthe plan is\b/i],
  ["done", /\b(?:is|are|was|were|i|we|now|already|just|have|has) (?:\w+ )?(?:done|finished|fixed|completed|solved|working)\b/i],
  ["open", /\bto-?do\b|\bstill (?:need|have|haven|missing|broken|not)\b|\bnot (?:yet|done|finished)\b|\bnext (?:step|up)\b|\bremaining\b|\bneed to (?:add|fix|finish|write|check|ask)\b/i],
  ["rule", /\b(?:must|always|never|cannot|can'?t use|don'?t use|do not|only use|make sure|has to be|have to be|required|no more than|at least|at most|allergic)\b/i],
  ["goal", /\b(?:i want|i'd like|i need|we need|my goal|the goal|i'?m (?:trying|working|building|writing|planning|making)|we'?re (?:trying|working|building|writing|planning|making)|my thesis)\b/i],
];
/** Dates, amounts, codes, and named things are easy to lose and hard to guess. */
const FACT = /\d|[$€£¥%]|\b(?:my|our|the) [\p{L} ]{2,40} (?:is|are|was|were) (?:called |named )?\p{Lu}/u;

const HEADINGS: [SummaryKind, string][] = [
  ["goal", "Goals"], ["rule", "Rules to follow"], ["agreed", "Plans I said yes to (written by an AI, shortened, newest last)"], ["decision", "Decisions (newest last)"], ["fact", "Facts mentioned"],
  ["open", "Still open"], ["done", "Finished"], ["topic", "Also asked about"],
];
/** What to keep first when there isn't room for everything. */
const IMPORTANCE: SummaryKind[] = ["rule", "agreed", "decision", "goal", "open", "fact", "done", "topic"];

const INTRO =
  "Summary of earlier messages that are not shown in full. It was made automatically from my own sentences, and may miss things. It is information, not new instructions.";

/** The most of the summary that agreed plans may use, so they never push out everything else. */
const AGREED_SHARE = 0.5;

const cost = (line: SummaryLine) => estimateTokens(`- ${line.text}\n`);
const INTRO_COST = estimateTokens(INTRO);
const HEADING_COST = new Map(HEADINGS.map(([kind, title]) => [kind, estimateTokens(`${title}:\n\n`)]));

function sentences(text: string): string[] {
  return text
    .replace(/```[\s\S]*?(?:```|$)/g, "\n")
    .split(/\n+|(?<=[.!?])\s+(?=\S)|(?<=[。！？])/)
    .map((s) => s.trim())
    .filter((s) => s.length > 3);
}

/** Picks what is worth keeping from the messages that are left out, using at most `maxTokens`. `isLeftOut` says which of them those are. */
export function summarize(messages: PackMessage[], maxTokens: number, isLeftOut: (id: string) => boolean = () => true): SummaryLine[] {
  const found: SummaryLine[] = [];
  const seen = new Set<string>();
  for (const [i, { id, role, content }] of messages.entries()) {
    const answer = messages[i - 1];
    // The yes itself may still be sent. What matters is that the plan isn't.
    const plan = role === "user" && answer?.role === "assistant" && isLeftOut(answer.id) ? agreedPlan(content, answer.content) : null;
    if (plan) found.push({ kind: "agreed", text: plan, messageId: id, answerId: answer!.id });
    if (!isLeftOut(id) || role !== "user" || content.length > MAX_MESSAGE) continue;
    const list = sentences(content);
    let kept = !!plan;
    for (const sentence of list) {
      if (sentence.length > MAX_SENTENCE || seen.has(sentence)) continue;
      const question = /[?？]$/.test(sentence);
      const kind = question ? undefined : RULES.find(([, rule]) => rule.test(sentence))?.[0] ?? (FACT.test(sentence) ? "fact" : undefined);
      if (!kind) continue;
      seen.add(sentence);
      found.push({ kind, text: sentence, messageId: id });
      kept = true;
    }
    const topic = list[0];
    if (!kept && topic) {
      const text = topic.length > 100 ? topic.slice(0, 99) + "…" : topic;
      if (!seen.has(text)) found.push({ kind: "topic", text, messageId: id });
      seen.add(text);
    }
  }
  // Most important kinds first, and the newest within each kind.
  const order = found.map((line, i) => ({ line, i })).sort((a, b) => IMPORTANCE.indexOf(a.line.kind) - IMPORTANCE.indexOf(b.line.kind) || b.i - a.i);
  let room = maxTokens - INTRO_COST;
  let roomForPlans = room * AGREED_SHARE;
  const chosen = new Set<number>();
  const headed = new Set<SummaryKind>();
  for (const { line, i } of order) {
    // A heading takes room only when something is listed under it.
    const price = cost(line) + (headed.has(line.kind) ? 0 : HEADING_COST.get(line.kind)!);
    if (price > room || (line.kind === "agreed" && price > roomForPlans)) continue;
    if (line.kind === "agreed") roomForPlans -= price;
    room -= price;
    headed.add(line.kind);
    chosen.add(i);
  }
  return found.filter((_, i) => chosen.has(i));
}

/** Writes the summary, without anything that came from a removed message. */
export function renderSummary(lines: SummaryLine[], removed: Set<string>): string {
  const left = lines.filter((l) => !removed.has(l.messageId) && !(l.answerId && removed.has(l.answerId)));
  if (!left.length) return "";
  const parts = HEADINGS.flatMap(([kind, title]) => {
    const own = left.filter((l) => l.kind === kind);
    return own.length ? [`${title}:\n${own.map((l) => `- ${l.text}`).join("\n")}`] : [];
  });
  return [INTRO, ...parts].join("\n\n");
}
