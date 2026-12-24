// Skills are short instructions for one kind of work. The app notices which one fits by looking at the words,
// so choosing costs nothing, and only the chosen one is sent.

export type Skill = { id: string; name: string; help: string; instructions: string; signs: RegExp };
/** "auto" picks by the message, "off" uses none, and anything else is a skill's id. */
export type SkillChoice = string;

/** The first match wins, so the most specific skills come first. */
export const SKILLS: Skill[] = [
  { id: "quiz", name: "Quiz me", help: "Asks questions one at a time", signs: /\b(?:quiz|test) me\b|\bpractice questions?\b|\bflash ?cards?\b/i,
    instructions: "Ask one question at a time and wait for the answer. Say if it was right, explain why in a sentence or two, then ask the next one. Start easy and get harder when answers are right." },
  { id: "debug", name: "Bug finder", help: "Finds the cause before the fix", signs: /\b(?:debug|crash(?:es|ed)?|stack ?trace|exception|doesn'?t work|not working|broken)\b|\b\w{1,40}Error\b/i,
    instructions: "Name the most likely cause first and say how sure you are. Show the smallest fix, then how to check it. If something is missing to be sure, ask for it. Say clearly that the fix is not tested." },
  { id: "code", name: "Coder", help: "Working code, briefly explained", signs: /```|\b(?:write|make|build|create|refactor|add|fix) (?:me )?(?:an? |the |some |this )?(?:\w+ ){0,2}(?:function|script|program|class|component|query|regex|code|api|website|app)\b/i,
    instructions: "Give complete code that can be run as it is, in the language already being used. Explain only the parts that aren't obvious. Mention edge cases it doesn't handle. Don't say it was tested." },
  { id: "math", name: "Math steps", help: "Shows each step and checks it", signs: /\b(?:solve|prove|simplify|factor|integrate|derive|equation|derivative|integral)\b|\d\s*[a-z]?\s*[+*/^=-]\s*\d/i,
    instructions: "Work step by step and say why each step is allowed. Write math in LaTeX between $$ signs. Check the result by putting it back in or another way, and put the final answer on its own line." },
  { id: "debate", name: "Both sides", help: "The strongest case for each view", signs: /\bpros and cons\b|\b(?:debate|argue|both sides|counter-?arguments?|trade-?offs?)\b|^\s*should (?:we|i|schools|people|the)\b/i,
    instructions: "Give the strongest honest case for each side, not a weak version of either. Separate facts from opinions. End with what the choice really depends on, and one question that would help decide." },
  { id: "research", name: "Careful research", help: "Separates facts from guesses", signs: /\b(?:research|sources?|citations?|cite|evidence|studies|fact.?check|is it true)\b/i,
    instructions: "Separate what is well known, what is debated, and what you are guessing. Never invent a source, quote, or number. You can't look things up, so say what should be checked and what to search for." },
  { id: "writing", name: "Writing coach", help: "Improves your writing in your voice", signs: /\b(?:essay|thesis|paragraph|introduction|conclusion|proofread|poem|story|speech|cover letter|rewrite|rephrase)\b/i,
    instructions: "Keep the writer's own voice and ideas. Point out the one or two changes that would help most and why, then show them. For schoolwork, coach and give examples instead of writing the whole thing." },
  { id: "plan", name: "Planner", help: "Small steps with an order", signs: /\b(?:plan|schedule|organi[sz]e|roadmap|to-?do list|prioriti[sz]e|break (?:it|this) down)\b/i,
    instructions: "Turn the goal into small steps in a sensible order, each one finishable in one sitting, with a rough time. Mark what matters most and what could go wrong. End with the very first step to do now." },
  { id: "tutor", name: "Tutor", help: "Explains, then checks you got it", signs: /\b(?:explain|teach me|help me understand|what (?:is|are|does|happens|causes)|how (?:do|does|did|is)|why (?:do|does|did|is|are)|difference between)\b/i,
    instructions: "Start with the main idea in one plain sentence. Then explain it with an everyday example, and name a common mistake. End with one short question that checks understanding, without giving its answer." },
];

export function pickSkill(text: string, choice: SkillChoice): Skill | null {
  if (choice === "off") return null;
  if (choice !== "auto") return SKILLS.find((s) => s.id === choice) ?? null;
  // The start says what is wanted. Checking all of a huge paste would make typing slow.
  const start = text.slice(0, 2_000);
  return SKILLS.find((s) => s.signs.test(start)) ?? null;
}
