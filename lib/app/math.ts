/**
 * AIs write math in several ways. This turns them all into $$...$$, which the Markdown reader understands,
 * without touching code or prices like $5.
 */
export function normalizeMath(text: string): string {
  if (!/[$\\]/.test(text)) return text;
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`|\$\$[\s\S]*?\$\$)/)
    .map((part, i) => (i % 2 ? part : part
      .replace(/\\\[([\s\S]+?)\\\]/g, (_, math: string) => "\n$$\n" + math.trim() + "\n$$\n")
      .replace(/\\\((.+?)\\\)/g, (_, math: string) => "$$" + math.trim() + "$$")
      .replace(/(?<![\\$\w])\$(?=[^\s$\d])([^$\n]*?[\\^_=+{}<>][^$\n]*?|[a-zA-Z])(?<=\S)\$(?![\w$])/g, (_, math: string) => "$$" + math + "$$")))
    .join("");
}
