// What people call each company's AI, and its color. The color is the same everywhere in the app.

const BRANDS: Record<string, { name: string; color: string; says: RegExp }> = {
  OpenAI: { name: "ChatGPT", color: "var(--ai-green)", says: /gpt/i },
  Anthropic: { name: "Claude", color: "var(--ai-orange)", says: /claude/i },
  Google: { name: "Gemini", color: "var(--ai-blue)", says: /gemini/i },
};
export const OTHER_COLOR = "var(--edge)";

export const brandName = (provider: string) => BRANDS[provider]?.name ?? provider;

/** The company decides. Answers pasted in from elsewhere only have a name, so that is the second choice. */
export const aiColor = (provider: string | undefined, name = "") =>
  (BRANDS[provider ?? ""] ?? Object.values(BRANDS).find((b) => b.says.test(name)))?.color ?? OTHER_COLOR;
