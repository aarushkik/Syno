export type SavedPrompt = { id: string; name: string; text: string };

/** Ready-made prompts. [Brackets] are blanks to fill in. */
export const STARTERS: SavedPrompt[] = [
  { id: "s-summarize", name: "Summarize", text: "Summarize this in five short points, then one sentence on why it matters:\n\n[paste text]" },
  { id: "s-simple", name: "Explain simply", text: "Explain [topic] to someone who has never heard of it. Use one everyday example." },
  { id: "s-feedback", name: "Honest feedback", text: "Give me honest feedback on this. What is the weakest part, and how would you fix it?\n\n[paste your work]" },
  { id: "s-study", name: "Study plan", text: "Make a study plan for [subject]. My test is on [date], and I have [time] each day." },
  { id: "s-argue", name: "Challenge my idea", text: "Here is what I think: [your idea]. Give me the strongest argument against it, and what would prove me wrong." },
  { id: "s-email", name: "Write an email", text: "Write an email to [who] about [what]. Keep it polite and short." },
];

/** The prompts that match what was typed after a slash. Null when the text isn't a slash command. */
export function matchPrompts(text: string, prompts: SavedPrompt[]): SavedPrompt[] | null {
  const typed = /^\/([^\n/]{0,40})$/.exec(text)?.[1];
  if (typed === undefined) return null;
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  const found = prompts.filter((p) => words.every((w) => `${p.name} ${p.text}`.toLowerCase().includes(w)));
  const named = (p: SavedPrompt) => (words[0] && p.name.toLowerCase().startsWith(words[0]) ? 0 : 1);
  return found.sort((a, b) => named(a) - named(b));
}

/** Where to put the cursor: on the first [blank], or at the end. */
export function fillPrompt(text: string): { text: string; from: number; to: number } {
  const blank = /\[[^\]\n]{1,40}\]/.exec(text);
  return blank ? { text, from: blank.index, to: blank.index + blank[0].length } : { text, from: text.length, to: text.length };
}
