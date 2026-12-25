// Reads the words out of Word and PowerPoint files. Both are zip files with XML inside.
// It all happens in the browser. Pictures, comments, and page headers are left out.

/** A small file can unpack to something enormous, so unpacking stops here. */
const MAX_UNPACKED = 50_000_000;

type Entry = { name: string; packed: Uint8Array<ArrayBuffer>; method: number };

function listZip(bytes: Uint8Array<ArrayBuffer>): Entry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // The list of contents is at the end, after an optional comment.
  let end = bytes.length - 22;
  const stop = Math.max(0, end - 65_535);
  while (end >= stop && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < stop || end < 0) throw new Error("not a zip");
  const entries: Entry[] = [];
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error("bad zip");
    const nameLength = view.getUint16(at + 28, true);
    const start = view.getUint32(at + 42, true);
    const data = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
    entries.push({
      name: new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)),
      method: view.getUint16(at + 10, true),
      packed: bytes.subarray(data, data + view.getUint32(at + 20, true)),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return entries;
}

/** Unpacks one file. Counts what really comes out, because the size written in the zip can be wrong. */
async function unpack({ packed, method }: Entry, budget: { left: number }): Promise<string> {
  const raw = new Blob([packed]).stream();
  const reader = (method === 0 ? raw : raw.pipeThrough(new DecompressionStream("deflate-raw"))).getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    budget.left -= value.length;
    if (budget.left < 0) {
      await reader.cancel();
      throw new Error("too big");
    }
    text += decoder.decode(value, { stream: true });
  }
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (text: string) => text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex?: string, number?: string, name?: string) => {
  if (name) return NAMED[name] ?? all;
  const code = hex ? parseInt(hex, 16) : Number(number);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
});

/** Text of a Word document or a slide. Their tags have the same short names: p, t, tab, br, tr, tc. */
function xmlText(xml: string): string {
  const blocks: string[] = [];
  let line = "";
  let mark = "";
  let inText = false;
  let settings = 0;
  let copies = 0;
  let cells: string[] | null = null;
  let cell = "";
  let rows: string[] = [];
  let tables = 0;
  for (const [, close, tag, rest, text] of xml.matchAll(/<(\/?)([\w:]+)([^>]*)>|([^<]+)/g)) {
    if (text !== undefined) {
      if (inText && !copies) line += plain(text);
      continue;
    }
    const name = tag!.replace(/^\w+:/, "");
    const alone = rest!.endsWith("/");
    const step = close ? -1 : alone ? 0 : 1;
    // Word saves text boxes twice, for old versions.
    if (name === "Fallback") copies += step;
    else if (name === "pPr") settings += step;
    else if (name === "t") inText = step > 0;
    else if (copies) continue;
    else if (settings) {
      const heading = name === "pStyle" && /val="Heading([1-6])"/.exec(rest!);
      if (heading) mark = `${"#".repeat(Number(heading[1]))} `;
      else if (name === "numPr" && !close && !mark) mark = "- ";
    } else if (name === "tab" && !close) line += "\t";
    else if ((name === "br" || name === "cr") && !close) line += "\n";
    else if (name === "tbl") {
      tables += step;
      if (!tables && rows.length) { blocks.push(rows.join("\n")); rows = []; }
    } else if (name === "tr" && step) {
      if (step > 0) cells = [];
      else if (cells) { rows.push(cells.join(" | ")); cells = null; }
    } else if (name === "tc" && step) {
      if (step < 0) cells?.push(cell.trim());
      cell = "";
    } else if (name === "p" && step <= 0) {
      const done = line.trim();
      if (done && cells) cell += `${cell ? " " : ""}${done.replace(/\s+/g, " ")}`;
      else if (done) blocks.push(mark + done);
      line = "";
      mark = "";
    }
  }
  return blocks.join("\n\n");
}

export async function officeText(bytes: Uint8Array<ArrayBuffer>, type: "docx" | "pptx"): Promise<string> {
  const entries = listZip(bytes);
  const budget = { left: MAX_UNPACKED };
  if (type === "docx") {
    const main = entries.find((e) => e.name === "word/document.xml");
    if (!main) throw new Error("no document");
    return xmlText(await unpack(main, budget));
  }
  const slides = entries.flatMap((e) => {
    const number = /^ppt\/slides\/slide(\d+)\.xml$/.exec(e.name)?.[1];
    return number ? [{ e, n: Number(number) }] : [];
  }).sort((a, b) => a.n - b.n);
  if (!slides.length) throw new Error("no slides");
  const pages: string[] = [];
  for (const { e, n } of slides) {
    const text = xmlText(await unpack(e, budget));
    if (text) pages.push(`[Slide ${n}]\n${text}`);
  }
  return pages.join("\n\n");
}
