import type { ChatRequest } from "@/lib/contract";

/** "off" sends everything the model has room for. */
export type SavingLevel = "off" | "light" | "balanced" | "max";

export type PackMessage = { id: string; role: "user" | "assistant"; content: string; incomplete?: boolean };
export type PackPin = { id: string; text: string };
export type NoteKind = "goal" | "decision" | "todo";
export type PackNote = { id: string; kind: NoteKind; text: string };
export type PackFile = { id: string; name: string; text: string; blockedModels: string[] };

export type SummaryKind = "goal" | "rule" | "agreed" | "decision" | "fact" | "open" | "done" | "topic";
/** One sentence copied from an older message, and which message it came from. */
export type SummaryLine = { kind: SummaryKind; text: string; messageId: string; /** The AI answer the text is from, for a plan the person said yes to. */ answerId?: string };

/** Remembers which older messages were chosen, so the start of the request stays the same. */
export type PackState = {
  modelId: string;
  level: SavingLevel;
  /** The last message that existed when the choice was made. Everything after it is simply added. */
  boundaryId: string;
  keptIds: string[];
  /** The summary made at that moment. It stays the same until the next choice. */
  summary?: SummaryLine[];
};

export type PackExtra = { id: string; label: string; text: string; reason: string };

export type PackInput = {
  systemInstructions: string;
  projectInstructions: string;
  pins: PackPin[];
  /** Goals, decisions, and unfinished to-dos. Always sent. */
  notes: PackNote[];
  messages: PackMessage[];
  files: PackFile[];
  /** Files to read from start to end, not only where words match. */
  wholeFiles?: string[];
  /** Files that were just attached. Read from start to end when no word in them matches. */
  newFiles?: string[];
  newMessage: string;
  /** Extra instructions for this one message, like a skill. Sent near the end, so the start stays the same. */
  extras?: PackExtra[];
  /** What to search old messages and files for. Normally the new message. */
  query?: string;
  /** Replaces the limit from the saving level and model. Used for handoffs. */
  limit?: number;
  model: { id: string; name: string; contextTokens: number };
  maxOutputTokens: number;
  level: SavingLevel;
  /** Ids from the report: a message id, a file id, or a file section id. */
  removed: string[];
  forced: string[];
  previous: PackState | null;
};

export type PackItemKind = "system" | "project" | "note" | "pin" | "summary" | "message" | "file" | "skill" | "new";

export type PackReportItem = {
  id: string;
  kind: PackItemKind;
  label: string;
  preview: string;
  tokens: number;
  sent: boolean;
  /** Must-send items cannot be removed. */
  required: boolean;
  choice: "removed" | "forced" | null;
  reason: string;
  /** Sent near the end as background, instead of in its place in the chat. */
  background?: boolean;
  /** For file sections: the file they belong to. */
  fileId?: string;
};

export type PackResult = {
  ok: boolean;
  /** Set when ok is false: what is wrong and how to fix it. */
  problem: string | null;
  messages: ChatRequest["messages"];
  /** Where each message above came from: a message id, or "system", "summary", "note", "background", or "new". */
  origins: string[];
  report: PackReportItem[];
  /** All of these are estimates. */
  sentTokens: number;
  fullTokens: number;
  limit: number;
  trimmed: boolean;
  /** Save this after sending and pass it back as `previous`. */
  state: PackState | null;
};
