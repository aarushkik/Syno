import type { TextItem } from "pdfjs-dist/types/src/display/api";

/** Reads the words out of a PDF, in the browser. Loaded only when someone adds a PDF. */
export async function pdfText(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  // The "legacy" build also works in browsers that are a few years old.
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const loading = pdf.getDocument({ data: bytes, verbosity: 0 });
  try {
    const doc = await loading.promise;
    const pages: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const text = joinLines((await page.getTextContent()).items.filter((i): i is TextItem => "str" in i));
      if (text) pages.push(`[Page ${n}]\n${text}`);
      page.cleanup();
    }
    return pages.join("\n\n");
  } finally {
    await loading.destroy();
  }
}

type Piece = Pick<TextItem, "str" | "hasEOL" | "height" | "transform">;

/** A PDF only stores where each piece of text sits. A bigger gap than usual between lines means a new paragraph. */
export function joinLines(items: Piece[]): string {
  let text = "";
  let last: { y: number; height: number } | null = null;
  for (const { str, hasEOL, height, transform } of items) {
    const y = transform[5] as number;
    if (str.trim()) {
      if (last && last.y - y > Math.max(last.height, height) * 1.9 && !text.endsWith("\n\n")) text = `${text.trimEnd()}\n\n`;
      last = { y, height };
    }
    text += str + (hasEOL ? "\n" : "");
  }
  return text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replaceAll("\0", "").trim();
}
