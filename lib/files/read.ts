import { fileProblem, MAX_DOCUMENT_BYTES, MAX_FILE_BYTES } from "@/lib/app/file-rules";

/** Reads one picked file as text. Throws a message to show if it can't. */
export async function readFile(file: File): Promise<string> {
  // A picture is the wrong kind of file however big it is, so that is said first.
  const wrongKind = fileProblem(file.name, "");
  if (wrongKind) throw new Error(wrongKind);
  const type = file.name.split(".").pop()?.toLowerCase();
  if (type !== "pdf" && type !== "docx" && type !== "pptx") {
    if (file.size > MAX_FILE_BYTES) throw new Error(`${file.name} is bigger than 1 MB. Split it into smaller files.`);
    return file.text();
  }
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error(`${file.name} is bigger than 25 MB. Split it into smaller files.`);
  let text: string;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    text = type === "pdf" ? await (await import("./pdf")).pdfText(bytes) : await (await import("./office")).officeText(bytes, type);
  } catch (error) {
    throw new Error(error instanceof Error && error.name === "PasswordException"
      ? `${file.name} is locked with a password. Save a copy without one, then add that.`
      : `${file.name} couldn't be read. It may be damaged. Try saving it again, or copy its text and paste it here.`);
  }
  if (!text.trim()) throw new Error(`${file.name} has no text in it. It may be a scan or pictures, and Syntavi can only read text for now.`);
  return text;
}
