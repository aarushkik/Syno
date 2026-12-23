import type { ChatErrorCode } from "@/lib/contract";
import type { NoteKind, PackState, SavingLevel } from "@/lib/packer/types";

/**
 * Where pins and files belong. Everything is looked up by scope, so one project
 * can never see another's. Chats outside a project have a scope of their own.
 */
export type Scope = `project:${string}` | `chat:${string}`;

export type Project = { id: string; name: string; instructions: string; createdAt: number };

export type Chat = {
  id: string;
  projectId: string | null;
  title: string;
  modelId: string;
  createdAt: number;
  updatedAt: number;
  removed: string[];
  forced: string[];
  packState: PackState | null;
};

export type Message = {
  id: string;
  chatId: string;
  order: number;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  status: "complete" | "streaming" | "incomplete";
  modelId?: string;
  modelName?: string;
  error?: { code: ChatErrorCode; message: string; retryAfterSeconds?: number };
  /** An earlier try that was replaced by a retry. Kept to read, never sent. */
  superseded?: boolean;
};

export type Pin = { id: string; scope: Scope; text: string; messageId: string | null; createdAt: number };
export type Note = { id: string; scope: Scope; kind: NoteKind; text: string; done: boolean; createdAt: number };
export type StoredFile = { id: string; scope: Scope; name: string; text: string; size: number; blockedModels: string[]; createdAt: number };

export type UsageRecord = {
  /** The request id: one record per AI request. */
  id: string;
  at: number;
  modelId: string;
  modelName: string;
  /** Estimates. */
  sentTokens: number;
  fullTokens: number;
};

export type AnswerLength = "short" | "normal" | "detailed";
export type Settings = {
  defaultModelId: string | null;
  level: SavingLevel;
  answerLength: AnswerLength;
  theme: "system" | "light" | "dark";
  welcomed: boolean;
};

export type Changes = Partial<{
  projects: Project[];
  chats: Chat[];
  messages: Message[];
  pins: Pin[];
  files: StoredFile[];
  notes: Note[];
  usage: UsageRecord[];
  drafts: { chatId: string; text: string }[];
  /** Change only some parts of a saved item, so two tabs can't undo each other. Skipped if it was deleted. */
  patchProjects: { id: string; change: Partial<Project> }[];
  patchChats: { id: string; change: Partial<Chat> }[];
  patchSettings: Partial<Settings>;
  deleteMessages: string[];
  deletePins: { id: string; scope: Scope }[];
  deleteNotes: { id: string; scope: Scope }[];
  deleteFiles: { id: string; scope: Scope }[];
}>;

/** What another tab changed. The lists of projects and chats, and the settings, may always have changed. */
export type Touched = { chatIds: string[]; scopes: Scope[]; everything?: boolean };

export type SearchHit = { chatId: string; snippet: string };

/** Where everything is saved. Swap the browser version for another by implementing this. */
export interface Storage {
  loadWorkspace(): Promise<{ projects: Project[]; chats: Chat[]; settings: Partial<Settings> | null }>;
  loadChat(chatId: string): Promise<{ messages: Message[]; draft: string }>;
  loadScope(scope: Scope): Promise<{ pins: Pin[]; files: StoredFile[]; notes: Note[] }>;
  loadUsage(): Promise<UsageRecord[]>;
  /** Saves all the changes together, or none of them. Skips anything that belongs to a deleted chat or project. */
  save(changes: Changes): Promise<void>;
  /** Also deletes the chat's messages and draft, and its own pins and files. */
  deleteChat(chatId: string): Promise<void>;
  /** Also deletes everything inside the project. */
  deleteProject(projectId: string): Promise<void>;
  searchMessages(text: string): Promise<SearchHit[]>;
  exportAll(): Promise<Record<string, unknown>>;
  deleteAll(): Promise<void>;
  /** Calls back when another tab changes something. Drafts are not included. */
  onChange(listener: (touched: Touched) => void): void;
}
