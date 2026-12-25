// "Yes, do it that way" means nothing without the plan it answers. These rules notice a yes to something an AI
// proposed, and keep a short copy of the proposal. Plain rules, so it costs nothing. They know English best.

const MOST = 600;
const MAX_YES = 200;

const NO = /^(?:no|nah|nope|wait|actually)\b|\b(?:don'?t|do not|not (?:that|this|the)|instead|rather|never ?mind|something else)\b/i;
/** Clearly about what was proposed. */
const PICKS = /\b(?:do|go with|use|like|love|keep|follow|choose|pick|try|build|make) (?:it|that|this|them|your|the)\b|\b(?:your|that|this) (?:plan|idea|way|version|approach|outline)\b/i;
/** Could also just be good manners, so these only count after a proposal. */
const POLITE = /^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|perfect|great|agreed|deal|exactly|love it|go ahead|go for it|good idea|that works|works for me|(?:sounds|looks) (?:good|great|right|perfect))\b/i;
const PROPOSES = /\b(?:plan|suggest|recommend|propose|options?|i'?d|you could|we could|we can|let'?s|should (?:i|we)|shall (?:i|we)|want me to|would you like|here'?s how|steps?)\b/i;

const ITEM = /^\s*(?:[-*•]|\d{1,2}[.)])\s+/;
const ORDER = ["first", "second", "third", "fourth", "fifth"];
const CHOICE = /\b(?:option|idea|plan|number|choice|#) ?(\d|[a-e])\b|\bthe (first|second|third|fourth|fifth|last) (?:one|option|idea|plan|choice)\b/i;

const clean = (line: string) => line.replace(ITEM, "").replace(/[*_`#|]+/g, "").replace(/\s+/g, " ").trim();
const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);

/** What the person agreed to, in short, or null when the message isn't a yes to a proposal. */
export function agreedPlan(reply: string, answer: string): string | null {
  const said = reply.trim();
  if (!said || said.length > MAX_YES || NO.test(said)) return null;
  const choice = CHOICE.exec(said);
  const asks = said.includes("?");
  const lines = answer.replace(/```[\s\S]*?(?:```|$)/g, "\n").split("\n").filter((l) => clean(l));
  const items = lines.filter((l) => ITEM.test(l)).map(clean);

  if (choice && !asks) {
    const [, label, ordinal] = choice;
    const named = label && lines.find((l) => new RegExp(`\\b(?:option|idea|plan|choice) ${label}\\b`, "i").test(l));
    const at = ordinal ? (ordinal.toLowerCase() === "last" ? items.length - 1 : ORDER.indexOf(ordinal.toLowerCase())) : /\d/.test(label!) ? Number(label) - 1 : label!.toLowerCase().charCodeAt(0) - 97;
    const picked = named ? clean(named) : items[at];
    if (picked) return cut(picked, MOST);
  }
  const proposes = PROPOSES.test(answer);
  if (asks || !(PICKS.test(said) ? proposes || items.length > 1 : POLITE.test(said) && proposes)) return null;

  const whole = lines.map(clean).join("; ").replace(/([:.!?;]);/g, "$1");
  if (whole.length <= MOST) return whole || null;
  // Too long to keep whole: the start of each step, or the first sentences when there are no steps.
  if (items.length < 2) return cut(whole, MOST);
  const each = Math.max(24, Math.floor((MOST - 2 * items.length) / items.length));
  return cut(items.map((item) => cut(item, each)).join("; "), MOST);
}
