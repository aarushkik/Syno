import type { ModelInfo } from "@/lib/contract";
import type { ModelDetails, Skill } from "@/lib/models/details";
import { estimateTokens } from "@/lib/packer/tokens";

// Auto mode. Plain rules choose the model, so choosing is free, instant, and always explainable.

/** The model id a chat uses when Auto mode is on. */
export const AUTO = "auto";
export type Preference = "economy" | "balanced" | "quality";
export type Task = "simple" | "general" | Skill;

const SIGNS: [Skill, RegExp][] = [
  ["code", /```|\b(?:code|coding|function|bug|debug|refactor|compile|stack ?trace|exception|typescript|javascript|python|java|sql|html|css|regex|api|unit tests?)\b|\b\w{1,40}Error\b|=>|\bdef \w{1,60}\(/i],
  ["math", /\b(?:prove|proof|solve|equation|integral|derivative|theorem|algebra|geometry|calculus|probability|fractions?|factor(?:ing)?|slope)\b|\$\$|\d\s*[+*/^=]\s*\d/i],
  ["writing", /\b(?:essay|story|poem|speech|article|blog|cover letter|paragraph|thesis|persuasive|proofread|narrative)\b/i],
];
const HARD = /\b(?:step by step|analy[sz]e|compare|design|architecture|refactor|debug|prove|proof|trade-?offs?|in depth|detailed|optimi[sz]e|strategy|evaluate|research|persuasive)\b/gi;

/** Works out the kind of task, and how strong a model it needs from 1 to 3. */
export function classify(text: string, historyTokens: number): { task: Task; level: 1 | 2 | 3 } {
  const start = text.slice(0, 4_000);
  const skill = SIGNS.find(([, sign]) => sign.test(start))?.[0];
  const hardWords = new Set((start.match(HARD) ?? []).map((w) => w.toLowerCase())).size;
  const words = text.trim().split(/\s+/).length;
  let points = hardWords + (skill ? 1 : 0) + (words > 150 ? 1 : 0) + (words > 600 ? 1 : 0) + (historyTokens > 8_000 ? 1 : 0);
  if (words <= 8 && !hardWords && points > 0) points--;
  if (!skill && !hardWords && words <= 8) return { task: "simple", level: 1 };
  return { task: skill ?? "general", level: points >= 3 ? 3 : points >= 1 || words > 8 ? 2 : 1 };
}

type Options = {
  text: string;
  models: ModelInfo[];
  detailsOf: (model: ModelInfo) => ModelDetails | null;
  preference: Preference;
  allowPaid: boolean;
  blockedProviders: string[];
  /** Models that failed a moment ago. */
  resting: string[];
  historyTokens: number;
  /** Token saving is off, so the whole chat should fit. */
  sendAll?: boolean;
  lastModelId: string | null;
};

const TASKS: Record<Task, string> = { simple: "a simple message", general: "a general question", code: "a coding task", math: "a math task", writing: "a writing task" };

/** The allowed models, best first, each with a reason in plain words. */
export function rankModels(o: Options): { model: ModelInfo; reason: string; score: number }[] {
  const { task, level } = classify(o.text, o.historyTokens);
  const shift = o.preference === "economy" ? -1 : o.preference === "quality" ? 1 : 0;
  const wanted = Math.min(3, Math.max(1, level + shift));
  // Only what surely has to be sent counts here. The packer trims the rest.
  const needed = estimateTokens(o.text) + Math.min(o.historyTokens, 2_000) + 500;
  const everything = estimateTokens(o.text) + o.historyTokens + 500;
  return o.models
    .filter((m) => (m.free || o.allowPaid) && !o.blockedProviders.includes(m.provider) && !o.resting.includes(m.id) && m.contextTokens * 0.9 > needed)
    .map((model) => {
      const details = o.detailsOf(model);
      const strength = details?.strength ?? 2;
      const price = model.free ? 0 : details ? details.inputPrice + details.outputPrice : 40;
      const skilled = task !== "simple" && task !== "general" && !!details?.goodAt.includes(task);
      const short = o.sendAll ? Math.max(0, 1 - (model.contextTokens * 0.9) / everything) : 0;
      // Having room for the whole chat matters more than everything else here.
      const score = (short ? -100 - 100 * short : 0) - Math.max(0, wanted - strength) * 10 - Math.max(0, strength - wanted) * 3
        - Math.min(price, 60) * (o.preference === "quality" ? 0.04 : o.preference === "economy" ? 0.2 : 0.1)
        + (skilled ? 4 : 0) + (model.id === o.lastModelId ? 1.5 : 0);
      const why = [
        `This looks like ${TASKS[task]}${level === 3 ? " that needs strong thinking" : ""}`,
        skilled ? `${model.name} is good at that` : strength >= wanted ? `${model.name} is strong enough` : `${model.name} is the strongest one allowed`,
        model.free ? "it's free" : details ? null : "its price isn't known",
      ].filter(Boolean);
      return { model, score, reason: `${why.join(", and ")}.`.replace(", and ", ": ") };
    })
    .sort((a, b) => b.score - a.score);
}
