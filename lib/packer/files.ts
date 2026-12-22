import type { PackFile } from "./types";

const SECTION_CHARS = 1_600;

export type FileSection = { id: string; file: PackFile; index: number; text: string; firstLine: number; lastLine: number };

/** Cuts a file into sections, at blank lines or line ends where possible. Joined together they equal the file. */
export function splitFile(file: PackFile): FileSection[] {
  const sections: FileSection[] = [];
  let start = 0;
  let line = 1;
  do {
    let end = Math.min(start + SECTION_CHARS, file.text.length);
    if (end < file.text.length) {
      const piece = file.text.slice(start, end);
      const blank = piece.lastIndexOf("\n\n");
      const newline = piece.lastIndexOf("\n");
      if (blank > SECTION_CHARS / 2) end = start + blank + 2;
      else if (newline > SECTION_CHARS / 4) end = start + newline + 1;
      else if (/[\uD800-\uDBFF]/.test(file.text[end - 1]!)) end--; // don't cut an emoji in half
    }
    const text = file.text.slice(start, end);
    const breaks = text.split("\n").length - 1;
    const lastLine = Math.max(line, line + breaks - (text.endsWith("\n") ? 1 : 0));
    sections.push({ id: `${file.id}#${sections.length}`, file, index: sections.length, text, firstLine: line, lastLine });
    line += breaks;
    start = end;
  } while (start < file.text.length);
  return sections;
}
