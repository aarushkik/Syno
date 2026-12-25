import type { StoredFile } from "@/lib/storage/types";

type When = { createdAt: number };

/** The files added for one message: after the message before it, or after the chat was made. */
export function attachedTo(files: StoredFile[], chat: When, before: When | undefined, until = Infinity): StoredFile[] {
  return files.filter((f) => (before ? f.createdAt > before.createdAt : f.createdAt >= chat.createdAt) && f.createdAt <= until);
}

const WHOLE = /\b(?:summar(?:y|i[sz]e)\w*|main (?:idea|point|argument)s?|key (?:idea|point|takeaway)s?|overview|outline|proofread|tl;?dr|(?:whole|entire) (?:file|document|essay|story|text|thing))\b/i;

/** Files the person wants read from start to end, like "summarize this". The ones they name, or the newest one. */
export function filesToReadWhole(files: StoredFile[], text: string, attached: StoredFile[]): string[] {
  if (!files.length || !WHOLE.test(text)) return [];
  const words = text.toLowerCase();
  const named = files.filter((f) => words.includes(f.name.toLowerCase()));
  const newest = files.reduce((a, b) => (b.createdAt >= a.createdAt ? b : a));
  return (named.length ? named : attached.length ? attached : [newest]).map((f) => f.id);
}
