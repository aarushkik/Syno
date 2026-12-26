import type { ChatErrorCode } from "@/lib/contract";
import type { SavedPrompt } from "@/lib/app/prompts";
import type { Preference } from "@/lib/router";
import type { NoteKind, PackState, SavingLevel } from "@/lib/packer/types";

/**
 * Where pins and files belong. Everything is looked up by scope, so one project
 * can never see another's. Chats outside a project have a scope of their own.
 */
export type Scope = `project:${string}` | `chat:${string}`;

export type Project = { id: string; name: string; instructions: string; createdAt: number; archived: boolean; /** Companies whose models must never be used here. */ blockedProviders: string[] };

export type Chat = {
  id: string;
  projectId: string | null;
  title: string;
  /** A model's id, or "auto". */
  modelId: string;
  archived: boolean;
  /** Which version to show after a message, when there is more than one. */
  choices: Record<string, string>;
  /** "auto", "off", or a skill's id. */
  skill: string;
  /** Kept at the top of the side list. */
  starred: boolean;
  /** Whether to write like the person: "auto", "on", or "off". */
  style: string;
  createdAt: number;
  updatedAt: number;
  removed: string[];
  forced: string[];
  packState: PackState | null;
};

/** One part of a split prompt, answered by its own model. */
export type AnswerPart = {
  title: string;
  /** What this part asked for, and the background it shared with the others. */
  text: string;
  shared: string;
  modelId: string;
  modelName: string;
  content: string;
  status: Message["status"];
  error?: Message["error"];
  usage?: Message["usage"];
};

/** Recorded when a different AI takes over: who had the chat before, why it stopped, and what the new one was given. */
export type Handover = { from: string; because?: ChatErrorCode; messages: number; pins: number; files: number; /** Older messages were sent as a summary. */ summary?: boolean };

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
  /** The message before this one. Null for the first. Missing in chats from before versions existed. */
  parentId?: string | null;
  /** Set when the prompt was split. `content` is then the parts joined together. */
  parts?: AnswerPart[];
  /** Estimates for a split prompt, next to sending the whole prompt to one model, or to every model used. */
  split?: { sentTokens: number; oneModelTokens: number; everyModelTokens: number; models: number };
  /** The skill used for this answer. */
  skill?: string;
  handover?: Handover;
  /** Why Auto mode picked this model. */
  autoReason?: string;
  /** File parts that were sent with the question, so an answer can be checked. */
  sources?: { fileId: string; name: string; version: number; lines: string }[];
  usage?: { sentTokens: number; fullTokens: number; repeatedTokens: number; cost: number | null; reportedInput?: number; reportedOutput?: number; seconds: number };
};

export type Pin = { id: string; scope: Scope; text: string; messageId: string | null; createdAt: number };
export type Note = { id: string; scope: Scope; kind: NoteKind; text: string; done: boolean; createdAt: number };
export type StoredFile = { id: string; scope: Scope; name: string; text: string; size: number; blockedModels: string[]; createdAt: number;
  /** An optional folder name, for keeping files organized. */
  folder: string;
  /** Always sent when it fits. */
  pinned: boolean;
  /** Never sent to any AI. */
  private: boolean;
  version: number;
  /** Set when it came from a connector. */
  source?: { connector: string; item: string; title: string };
  /** Older versions, newest first. */
  history: { version: number; text: string; savedAt: number }[];
};

export type UsageRecord = {
  /** The request id: one record per AI request. */
  id: string;
  at: number;
  modelId: string;
  modelName: string;
  /** Estimates. */
  sentTokens: number;
  fullTokens: number;
  chatId: string;
  projectId: string | null;
  provider: string;
  /** Tokens at the start that were the same as in the request before. An estimate. */
  repeatedTokens: number;
  /** An estimate. Null while the answer is still arriving. */
  outputTokens: number | null;
  /** What the AI company reported, when it did. */
  reportedInput?: number;
  reportedOutput?: number;
  /** Estimated US dollars. Null when the price isn't known. */
  cost: number | null;
  /** The most this could cost, held against the spending limit until it finishes. */
  reserved?: number;
  outcome: "running" | "complete" | "stopped" | "failed";
};

export type AnswerLength = "short" | "normal" | "detailed";
export type Settings = {
  defaultModelId: string | null;
  level: SavingLevel;
  answerLength: AnswerLength;
  theme: "system" | "light" | "dark";
  welcomed: boolean;
  favorites: string[];
  autoPreference: Preference;
  /** Whether Auto mode may choose models that cost money. */
  autoPaid: boolean;
  /** Whether another AI may finish an answer by itself when one stops. Only while the app is picking. */
  takeOver: boolean;
  /** US dollars per month. Null means no limit. */
  monthlyLimit: number | null;
  sidebarOpen: boolean;
  panelOpen: boolean;
  /** The holiday look, in season. */
  festive: boolean;
  /** Whether prompts with several tasks are split across models. */
  split: boolean;
  /** Prompts the person saved, opened with "/". */
  prompts: SavedPrompt[];
  /** How the person writes. The sample never leaves the device; only the rules and example are sent. */
  style: { sample: string; rules: string; example: string } | null;
  /** Connected apps, and what the person typed to set them up. Never keys or passwords. */
  connectors: Record<string, Record<string, string>>;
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
  /** Places something was moved out of, so other tabs look again. */
  movedFrom: Scope[];
  deletePins: { id: string; scope: Scope }[];
  deleteNotes: { id: string; scope: Scope }[];
  deleteFiles: { id: string; scope: Scope }[];
}>;

/** What another tab changed. The lists of projects and chats, and the settings, may always have changed. */
export type Touched = { chatIds: string[]; scopes: Scope[]; everything?: boolean };

/** A chat that matches a search, the message that fits best, and the words in it that matched. */
export type SearchHit = { chatId: string; messageId: string | undefined; found: string[]; snippet: string };

/** Where everything is saved. Swap the browser version for another by implementing this. */
export interface Storage {
  loadWorkspace(): Promise<{ projects: Project[]; chats: Chat[]; settings: Partial<Settings> | null }>;
  loadChat(chatId: string): Promise<{ messages: Message[]; draft: string }>;
  loadScope(scope: Scope): Promise<{ pins: Pin[]; files: StoredFile[]; notes: Note[] }>;
  loadUsage(): Promise<UsageRecord[]>;
  /** Saves all the changes together, or none of them. Skips anything that belongs to a deleted chat or project. */
  save(changes: Changes): Promise<void>;
  /**
   * Adds a usage record only if the month's total stays within the limit. Checked and saved in one step,
   * so two requests at the same moment can't both use the last of it. Returns false if it doesn't fit.
   */
  reserveUsage(record: UsageRecord, since: number, limit: number | null): Promise<boolean>;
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
