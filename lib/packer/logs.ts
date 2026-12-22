const LOG_LINE =
  /^\s*(?:\[?\d{4}-\d\d-\d\d|\[?\d{1,2}:\d\d:\d\d|\w{3} +\d{1,2} \d\d:\d\d|\[?(?:trace|debug|info|warn|warning|error|fatal|notice)\b|at \S+|File ")/i;
const MIN_LINES = 80;
const EDGE_LINES = 25;
const EDGE_CHARS = 3_000;

/** Shortens a very long log to its start and end. Returns null for anything that isn't one. */
export function shortenLog(text: string): string | null {
  const lines = text.split("\n");
  if (lines.length < MIN_LINES) return null;
  if (lines.filter((l) => LOG_LINE.test(l)).length < lines.length / 2) return null;
  const start = lines.slice(0, EDGE_LINES).join("\n").slice(0, EDGE_CHARS);
  const end = lines.slice(-EDGE_LINES).join("\n").slice(-EDGE_CHARS);
  return `${start}\n[... ${lines.length - 2 * EDGE_LINES} lines in the middle of this log were left out to save space ...]\n${end}`;
}
