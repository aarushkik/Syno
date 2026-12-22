export const MAX_FILE_BYTES = 1_048_576;

export const FILE_TYPES =
  "txt md csv json js jsx ts tsx mjs cjs py java c h cpp hpp cs go rs rb php swift kt sql sh html css scss xml yaml yml toml ini r lua vue svelte".split(" ");

/** Returns what is wrong with a file, or null if it can be used. */
export function fileProblem(name: string, text: string): string | null {
  const type = name.split(".").pop()?.toLowerCase() ?? "";
  if (!name.includes(".") || !FILE_TYPES.includes(type)) return `${name} is not a supported type. Use text, Markdown, CSV, JSON, or code files.`;
  if (new TextEncoder().encode(text).length > MAX_FILE_BYTES) return `${name} is bigger than 1 MB. Split it into smaller files.`;
  if (text.includes("\0") || text.includes("\uFFFD")) return `${name} doesn't look like a plain text file. Save it as UTF-8 text and try again.`;
  return null;
}
