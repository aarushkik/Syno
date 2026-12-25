/** The honest ending of a sample answer. Copies and exports keep it. On screen, the Sample label already says it. */
const SAMPLE_ENDING = /\n\n\*This is an? (?:demo answer, |example\. )[^\n]*$/;

/** An answer as it is shown. While it arrives, a bold mark that isn't closed yet is closed or left out, so nobody sees raw stars. */
export function forReading(text: string, arriving: boolean): string {
  const shown = text.replace(SAMPLE_ENDING, "");
  if (!arriving || (shown.match(/^```/gm)?.length ?? 0) % 2) return shown;
  const start = shown.lastIndexOf("\n") + 1;
  const line = shown.slice(start).replace(/(^|\s)\*{1,2}$/, "$1");
  return shown.slice(0, start) + line + ((line.match(/\*\*/g)?.length ?? 0) % 2 ? "**" : "");
}
