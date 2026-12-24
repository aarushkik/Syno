import { pickSkill } from "@/lib/skills";

// Learns how someone writes by measuring a sample. No AI is used, and the sample stays on the device.
// What gets sent is the short list of habits plus one real example, only when something is being drafted.

export type Style = { rules: string; example: string };
/** "auto" uses the style when drafting. "on" and "off" are a person's choice for one chat. */
export type StyleChoice = "auto" | "on" | "off";

const MIN_WORDS = 40;
/** Enough to learn from. More only takes longer. */
const MAX_SAMPLE = 60_000;
const CASUAL_WORDS = /^(?:gonna|wanna|gotta|kinda|sorta|lol|haha|omg|btw|tho|ngl|tbh|idk|yeah|yep|nope|ya|u|ur|thx|pls|cuz|super|totally|honestly|literally|basically|actually)$/;
const GREETING = /^(hey|hi|hello|dear|good (?:morning|afternoon|evening)|yo|greetings)\b[^\n]{0,30}/i;
const CLOSING = /^(sincerely|best(?: regards| wishes)?|regards|thanks(?: so much| again)?|thank you|cheers|love|yours truly|see ya|see you|talk soon|respectfully)\b[^\n.]{0,20}[,.!]?$/i;
const PLAIN = new Set("the a an and or but so if of to in on at for with from by as is are was were be been am i you he she it we they me my your our their his her its this that these those not no do does did have has had will would can could should just about there here what when which who how all some more than then also very really because into out up down over after before only even still most other such own same too much many any each few where why while during both between against once again further it's i'm don't can't won't i've i'll didn't that's you're we're isn't wasn't".split(" "));

const often = (list: string[]) => [...Map.groupBy(list, (x) => x)].map(([word, all]) => [word, all.length] as const).sort((a, b) => b[1] - a[1]);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Describes how the sample is written. Null when there isn't enough of it. */
export function learnStyle(sample: string): Style | null {
  const text = sample.slice(0, MAX_SAMPLE).replace(/\r\n/g, "\n").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').trim();
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w) && w.length < 60);
  if (words.length < MIN_WORDS) return null;
  const plain = words.map((w) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""));
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const sentences = text.split(/(?<=[.!?…])(?<!\b(?:Mr|Ms|Mrs|Dr|St|vs|etc)\.)\s+|\n+/).map((s) => s.trim())
    // Greetings, sign-offs, and names aren't sentences.
    .filter((s) => /\p{L}/u.test(s) && (/[.!?…]$/.test(s) || s.split(/\s+/).length > 5) && !CLOSING.test(s));
  if (!sentences.length) return null;
  const share = (test: (s: string) => boolean, list = sentences) => list.filter(test).length / (list.length || 1);
  const rules: string[] = [];

  const lengths = sentences.map((s) => s.split(/\s+/).length);
  const average = lengths.reduce((a, b) => a + b, 0) / lengths.length;
  const varied = Math.max(...lengths) > average * 2 && Math.min(...lengths) < average / 2;
  rules.push(`${average < 11 ? "Short sentences" : average < 18 ? "Medium-length sentences" : "Long sentences"}, about ${Math.round(average)} words each${varied ? ", mixing short and long" : ""}.`);

  const contractions = plain.filter((w) => /'(?:s|t|re|ve|ll|d|m)$/.test(w)).length / words.length;
  if (contractions > 0.015) rules.push("Uses contractions, like \"it's\" and \"don't\".");
  else if (contractions === 0 && words.length > 60) rules.push("Avoids contractions: \"it is\", not \"it's\".");
  if (share((s) => /^\p{Ll}/u.test(s)) > 0.4) rules.push("Often starts sentences in lowercase.");
  if (plain.filter((w) => w === "i").length > 2 && !/\bI\b/.test(text)) rules.push("Writes \"i\" in lowercase.");
  const shouting = share((s) => s.endsWith("!"));
  if (shouting > 0.2) rules.push(`Uses exclamation marks ${shouting > 0.5 ? "a lot" : "often"}.`);
  if (share((s) => s.endsWith("?")) > 0.2) rules.push("Asks the reader questions.");
  const per100 = (mark: RegExp) => ((text.match(mark) ?? []).length / words.length) * 100;
  if (per100(/;/g) > 0.5) rules.push("Uses semicolons.");
  if (per100(/ [—–-] |—/g) > 0.8) rules.push("Uses dashes for side thoughts.");
  if (per100(/\.\.\.|…/g) > 0.6) rules.push("Trails off with \"...\".");
  if (per100(/\([^)]{1,120}\)/g) > 0.6) rules.push("Adds side notes in parentheses.");
  const emoji = [...new Set(text.match(/\p{Extended_Pictographic}/gu) ?? [])];
  if (emoji.length) rules.push(`Uses emoji such as ${emoji.slice(0, 4).join(" ")}.`);

  const casual = often(plain.filter((w) => CASUAL_WORDS.test(w))).slice(0, 5).map(([w]) => `"${w}"`);
  if (casual.length) rules.push(`Casual words: ${casual.join(", ")}.`);
  const longWords = plain.filter((w) => w.length > 8).length / words.length;
  rules.push(longWords > 0.14 ? "Precise, formal vocabulary." : longWords < 0.06 ? "Simple, everyday words." : "Plain but varied vocabulary.");
  const favorites = often(plain.filter((w) => w.length > 3 && !PLAIN.has(w) && !CASUAL_WORDS.test(w) && !/\d/.test(w))).filter(([, n]) => n >= Math.max(3, words.length / 250)).slice(0, 4).map(([w]) => `"${w}"`);
  if (favorites.length) rules.push(`Words that come up often: ${favorites.join(", ")}.`);
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.split(/\s+/).length);
  if (paragraphs.length > 2) rules.push(paragraphs.reduce((a, b) => a + b, 0) / paragraphs.length < 45 ? "Short paragraphs." : "Full paragraphs.");
  const greeting = often(lines.flatMap((l) => GREETING.exec(l)?.[1] ?? [])).at(0)?.[0];
  const closing = often(lines.flatMap((l) => CLOSING.exec(l)?.[1] ?? [])).at(0)?.[0];
  if (greeting) rules.push(`Starts messages with "${greeting}".`);
  if (closing) rules.push(`Ends messages with "${cap(closing)}".`);

  // The most typical stretch: two neighbouring sentences closest to the usual length.
  const usable = sentences.map((s, i) => ({ s, i })).filter(({ s }) => s.length > 15 && s.length < 260 && !GREETING.test(s) && !CLOSING.test(s));
  const best = usable.sort((a, b) => Math.abs(a.s.split(/\s+/).length - average) - Math.abs(b.s.split(/\s+/).length - average)).slice(0, 2).sort((a, b) => a.i - b.i);
  return { rules: rules.map((r) => `- ${r}`).join("\n"), example: (best.length ? best.map((b) => b.s) : [text.slice(0, 200)]).join("\n") };
}

const DRAFTING = /\b(?:write|draft|compose|reply|respond|answer|rewrite|rephrase|word)\b[\s\S]{0,60}\b(?:emails?|messages?|texts?|letters?|notes?|posts?|captions?|bio|essays?|paragraphs?|speech|story|introduction|conclusion|reviews?|replies|reply|response|statement|invitation|thank.?you|to (?:my|him|her|them|this))\b|\b(?:in|like) my (?:own )?(?:style|voice|words)\b|\b(?:sound|write|writes) like me\b/i;
const NOT_WRITING = new Set(["code", "debug", "math"]);

/** Whether a message is asking for something in the person's own voice. */
export function wantsStyle(text: string, choice: StyleChoice | string): boolean {
  if (choice !== "auto") return choice === "on";
  const start = text.slice(0, 2_000);
  return DRAFTING.test(start) && !NOT_WRITING.has(pickSkill(start, "auto")?.id ?? "");
}

export const styleNote = ({ rules, example }: Style) =>
  `This is how I write. When you write something for me, match it, and don't mention it.\n${rules}\nAn example of my writing:\n"""\n${example}\n"""`;
