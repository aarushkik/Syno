// The page may run its own scripts, but can't load, send, or open anything. It also runs in a frame without
// access to Syntavi or its data. The rule comes first, and a later one can only make it stricter.
const RULES = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'";
const HEAD = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${RULES}"><meta name="viewport" content="width=device-width">`;

/** The page to show for a block of code, or null if it can't be shown. */
export function previewPage(language: string | undefined, code: string): string | null {
  if (language === "html") return HEAD + code;
  if (language === "svg") return `${HEAD}<style>body{margin:0;display:grid;place-items:center;min-height:100vh}svg{max-width:100%;height:auto}</style>${code}`;
  return null;
}
