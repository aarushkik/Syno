import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { fileProblem } from "@/lib/app/file-rules";
import { officeText } from "@/lib/files/office";

/** Makes a small zip, the way Word and PowerPoint do. */
function zip(files: Record<string, string>, claim?: number): Uint8Array<ArrayBuffer> {
  const parts: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const packed = deflateRawSync(Buffer.from(text));
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt32LE(packed.length, 18); head.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(claim ?? text.length, 24); entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(at, 42);
    parts.push(head, Buffer.from(name), packed);
    list.push(entry, Buffer.from(name));
    at += 30 + name.length + packed.length;
  }
  const size = list.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...parts, ...list, end]));
}
const word = (body: string) => zip({ "word/document.xml": `<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>` });
const p = (text: string, style = "") => `<w:p><w:pPr>${style}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;

describe("Word files", () => {
  it("reads a real one, with accents and quotes", async () => {
    const text = await officeText(new Uint8Array(readFileSync("tests/fixtures/essay.docx")), "docx");
    expect(text).toContain("The Silk Road\n");
    expect(text).toContain("The journey could take a year.");
    expect(text).toContain("Café owners & monks shared “news” along the way.");
    expect(text).toContain("Camels carried most goods.");
    expect(text).not.toMatch(/<|w:/);
  });
  it("keeps headings, lists, tables, and line breaks", async () => {
    const text = await officeText(word(
      p("Plan", '<w:pStyle w:val="Heading1"/>') + p("Buy beans", "<w:numPr/>") + `<w:p><w:r><w:t>one</w:t><w:br/><w:t>two</w:t><w:tab/><w:t>three</w:t></w:r></w:p>`
      + `<w:tbl><w:tr><w:tc>${p("Day")}</w:tc><w:tc>${p("Height")}</w:tc></w:tr><w:tr><w:tc>${p("1")}</w:tc><w:tc>${p("2 cm")}</w:tc></w:tr></w:tbl>`), "docx");
    expect(text).toBe("# Plan\n\n- Buy beans\n\none\ntwo\tthree\n\nDay | Height\n1 | 2 cm");
  });
  it("leaves out deleted text and second copies of text boxes", async () => {
    const text = await officeText(word(`<w:p><w:del><w:r><w:delText>gone</w:delText></w:r></w:del><mc:AlternateContent><mc:Choice><w:t>box</w:t></mc:Choice><mc:Fallback><w:t>box</w:t></mc:Fallback></mc:AlternateContent></w:p>`), "docx");
    expect(text).toBe("box");
  });
});

it("PowerPoint: slides are read in number order", async () => {
  const slide = (t: string) => `<p:sld><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:sld>`;
  const text = await officeText(zip({ "ppt/slides/slide10.xml": slide("Ten"), "ppt/slides/slide2.xml": slide("Two"), "ppt/slides/slide1.xml": slide("Rock &amp; roll") }), "pptx");
  expect(text).toBe("[Slide 1]\nRock & roll\n\n[Slide 2]\nTwo\n\n[Slide 10]\nTen");
});

describe("broken files", () => {
  it("something that isn't a Word file is refused", async () => {
    await expect(officeText(new Uint8Array([1, 2, 3]), "docx")).rejects.toThrow();
    await expect(officeText(zip({ "other.xml": "x" }), "docx")).rejects.toThrow();
  });
  it("a file that unpacks to something enormous is stopped, even when it lies about its size", async () => {
    const huge = zip({ "word/document.xml": " ".repeat(60_000_000) }, 100);
    await expect(officeText(huge, "docx")).rejects.toThrow();
  });
});

it("names of documents are allowed, and older Office files say what to do", () => {
  for (const name of ["a.pdf", "a.docx", "A.PPTX", "a.md"]) expect(fileProblem(name, "text")).toBeNull();
  expect(fileProblem("old.doc", "x")).toContain("Save it as .docx");
  expect(fileProblem("photo.jpg", "x")).toContain("picture");
});
