import type { ModelInfo, Status } from "@/lib/contract";
import type { Api } from "@/lib/client/api";
import type { Chat, Message, Pin, Project, Scope, Settings, Storage, StoredFile, UsageRecord } from "@/lib/storage/types";
import { fileProblem } from "./file-rules";
import { answerTokens, buildPack, scopeOf } from "./request";

export type State = {
  ready: boolean;
  /** Set when the browser's storage can't be opened or a save failed. */
  storageProblem: string | null;
  models: ModelInfo[] | null;
  modelsFailed: boolean;
  status: Status | null;
  settings: Settings;
  projects: Project[];
  chats: Chat[];
  /** Filled in as chats and projects are opened. */
  messages: Record<string, Message[]>;
  drafts: Record<string, string>;
  pins: Partial<Record<Scope, Pin[]>>;
  files: Partial<Record<Scope, StoredFile[]>>;
  /** Chats that are waiting for or receiving an answer. */
  running: Record<string, true>;
};

export const DEFAULT_SETTINGS: Settings = { defaultModelId: null, level: "balanced", answerLength: "normal", theme: "system", welcomed: false };
export const NEW_CHAT_TITLE = "New chat";

const EMPTY: State = {
  ready: false, storageProblem: null, models: null, modelsFailed: false, status: null, settings: DEFAULT_SETTINGS,
  projects: [], chats: [], messages: {}, drafts: {}, pins: {}, files: {}, running: {},
};
const SAVE_EVERY_MS = 400;
const newId = () => crypto.randomUUID();
const without = <T>(record: Record<string, T>, key: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export type Workspace = ReturnType<typeof createWorkspace>;

/** The app's data and everything that can be done to it. No UI code. */
export function createWorkspace(storage: Storage, api: Api) {
  let state = EMPTY;
  const listeners = new Set<() => void>();
  const runs = new Map<string, AbortController>();

  const set = (change: Partial<State>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };
  const save: Storage["save"] = async (changes) => {
    try {
      await storage.save(changes);
      if (state.storageProblem) set({ storageProblem: null });
    } catch (error) {
      set({ storageProblem: "Your last change couldn't be saved. The browser's storage may be full or blocked. Export your data in Settings, then delete old chats or files." });
      throw error;
    }
  };

  const findChat = (id: string) => state.chats.find((c) => c.id === id);
  const mustFindChat = (id: string) => {
    const chat = findChat(id);
    if (!chat) throw new Error("This chat no longer exists.");
    return chat;
  };
  const setMessages = (chatId: string, messages: Message[]) => set({ messages: { ...state.messages, [chatId]: messages } });
  const patchChat = async (id: string, change: Partial<Chat>) => {
    const chat = { ...mustFindChat(id), ...change };
    set({ chats: state.chats.map((c) => (c.id === id ? chat : c)) });
    await save({ chats: [chat] });
  };
  const patchMessage = (chatId: string, id: string, change: Partial<Message>) =>
    setMessages(chatId, (state.messages[chatId] ?? []).map((m) => (m.id === id ? { ...m, ...change } : m)));

  const refreshStatus = async () => set({ status: await api.getStatus().catch(() => null) });
  const loadModels = async () => {
    set({ modelsFailed: false });
    try {
      set({ models: await api.getModels() });
    } catch {
      set({ modelsFailed: true });
    }
  };

  const openScope = async (scope: Scope) => {
    if (!state.pins[scope]) {
      const { pins, files } = await storage.loadScope(scope);
      set({ pins: { ...state.pins, [scope]: pins }, files: { ...state.files, [scope]: files } });
    }
  };
  const openChat = async (chatId: string) => {
    const chat = findChat(chatId);
    if (!chat) return;
    await openScope(scopeOf(chat));
    if (!state.messages[chatId]) {
      const { messages, draft } = await storage.loadChat(chatId);
      if (state.messages[chatId] || !findChat(chatId)) return;
      // An answer still marked "streaming" was cut off by a refresh.
      const settled = messages.map((m) => (m.status === "streaming" ? { ...m, status: "incomplete" as const } : m));
      set({ messages: { ...state.messages, [chatId]: settled }, drafts: { ...state.drafts, [chatId]: draft } });
    }
  };

  /** Makes one AI request and saves the answer as it arrives. Returns a problem to show, or null. */
  const ask = async (
    chatId: string, text: string,
    plan: (messages: Message[]) => { history: Message[]; change: (m: Message[]) => Message[]; userMessage?: Message },
    modelId?: string,
  ): Promise<string | null> => {
    if (state.running[chatId]) return null;
    // Locked before anything slow, so a double click can't send twice.
    set({ running: { ...state.running, [chatId]: true } });
    const controller = new AbortController();
    runs.set(chatId, controller);
    try {
      await openChat(chatId);
      const chat = { ...mustFindChat(chatId), ...(modelId ? { modelId } : {}) };
      const model = state.models?.find((m) => m.id === chat.modelId);
      if (!model) return "This model isn't available. Pick another model.";

      const before = state.messages[chatId] ?? [];
      const { history, change, userMessage } = plan(before);
      const packed = buildPack(state, chat, model, text, history);
      if (!packed.ok) return packed.problem;

      const now = Date.now();
      const requestId = newId();
      const order = (before.at(-1)?.order ?? 0) + 1;
      const reply: Message = {
        id: newId(), chatId, order: order + 1, role: "assistant", content: "", createdAt: now, status: "streaming", modelId: model.id, modelName: model.name,
      };
      const kept = change(before);
      const after = [...kept, ...(userMessage ? [{ ...userMessage, order }] : []), reply];
      const updated: Chat = {
        ...chat, updatedAt: now, packState: packed.state,
        title: chat.title === NEW_CHAT_TITLE && userMessage ? text.trim().split("\n")[0]!.slice(0, 60) : chat.title,
      };
      const usage: UsageRecord = { id: requestId, at: now, modelId: model.id, modelName: model.name, sentTokens: packed.sentTokens, fullTokens: packed.fullTokens };
      const keptIds = new Set(after.map((m) => m.id));
      await save({
        chats: [updated], usage: [usage],
        messages: after.filter((m) => !before.includes(m)),
        deleteMessages: before.filter((m) => !keptIds.has(m.id)).map((m) => m.id),
        ...(userMessage ? { drafts: [{ chatId, text: "" }] } : {}),
      });
      if (!findChat(chatId)) return null;
      set({
        chats: state.chats.map((c) => (c.id === chatId ? updated : c)),
        messages: { ...state.messages, [chatId]: after },
        ...(userMessage ? { drafts: { ...state.drafts, [chatId]: "" } } : {}),
      });

      const saveReply = async () => {
        const current = state.messages[chatId]?.find((m) => m.id === reply.id);
        if (current && findChat(chatId)) await save({ messages: [current] });
      };
      let content = "";
      let timer: ReturnType<typeof setTimeout> | undefined;
      let ending: Partial<Message> = { status: "incomplete" };
      if (!controller.signal.aborted) {
        const events = api.chat({ chatId, requestId, modelId: model.id, messages: packed.messages, maxOutputTokens: answerTokens(model, state.settings.answerLength) }, controller.signal);
        for await (const event of events) {
          if (controller.signal.aborted) break;
          if (event.type === "text") {
            content += event.text;
            patchMessage(chatId, reply.id, { content });
            timer ??= setTimeout(() => {
              timer = undefined;
              saveReply().catch(() => {}); // already shown as a storage problem
            }, SAVE_EVERY_MS);
          } else if (event.type === "error") {
            const { type: _, ...error } = event;
            ending = { status: "incomplete", error };
          } else {
            ending = { status: "complete" };
          }
        }
      }
      clearTimeout(timer);
      patchMessage(chatId, reply.id, ending);
      await saveReply();
      return null;
    } catch (error) {
      // Only storage problems reach here. The api turns its own failures into events.
      const stuck = state.messages[chatId]?.find((m) => m.status === "streaming");
      if (stuck) patchMessage(chatId, stuck.id, { status: "incomplete" });
      return state.storageProblem ?? (error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      runs.delete(chatId);
      set({ running: without(state.running, chatId) as State["running"] });
      void refreshStatus();
    }
  };

  const addPinTo = async (scope: Scope, text: string, messageId: string | null = null) => {
    await openScope(scope);
    const pin: Pin = { id: newId(), scope, text, messageId, createdAt: Date.now() };
    await save({ pins: [pin] });
    set({ pins: { ...state.pins, [scope]: [...(state.pins[scope] ?? []), pin] } });
  };

  const stop = (chatId: string) => runs.get(chatId)?.abort();

  const forgetChats = (ids: string[]) => {
    ids.forEach(stop);
    let { messages, drafts, pins, files } = state;
    for (const id of ids) {
      messages = without(messages, id);
      drafts = without(drafts, id);
      pins = without(pins, `chat:${id}`);
      files = without(files, `chat:${id}`);
    }
    set({ chats: state.chats.filter((c) => !ids.includes(c.id)), messages, drafts, pins, files });
  };

  return {
    get: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    scopeOf: (chatId: string) => scopeOf(mustFindChat(chatId)),

    async start() {
      try {
        const { projects, chats, settings } = await storage.loadWorkspace();
        set({ projects: projects.sort((a, b) => a.createdAt - b.createdAt), chats, settings: { ...DEFAULT_SETTINGS, ...settings } });
      } catch {
        set({ storageProblem: "This browser is blocking storage, so chats can't be saved. Turn off private browsing or allow site data, then reload." });
      }
      await Promise.all([loadModels(), refreshStatus()]);
      set({ ready: true });
    },
    loadModels,
    refreshStatus,
    openChat,
    openScope,

    async createChat(projectId: string | null): Promise<Chat> {
      const now = Date.now();
      const models = state.models ?? [];
      const modelId = (models.find((m) => m.id === state.settings.defaultModelId) ?? models[0])?.id ?? "";
      const chat: Chat = { id: newId(), projectId, title: NEW_CHAT_TITLE, modelId, createdAt: now, updatedAt: now, removed: [], forced: [], packState: null };
      await save({ chats: [chat] });
      set({ chats: [...state.chats, chat], messages: { ...state.messages, [chat.id]: [] }, drafts: { ...state.drafts, [chat.id]: "" } });
      await openScope(scopeOf(chat));
      return chat;
    },
    renameChat: (id: string, title: string) => patchChat(id, { title: title.trim() || NEW_CHAT_TITLE }),
    setModel: (id: string, modelId: string) => patchChat(id, { modelId }),
    /** Removes an item from requests, forces it in, or (null) goes back to automatic. */
    setChoice(chatId: string, itemId: string, choice: "removed" | "forced" | null) {
      const { removed, forced } = mustFindChat(chatId);
      const drop = (list: string[]) => list.filter((id) => id !== itemId);
      return patchChat(chatId, {
        removed: choice === "removed" ? [...drop(removed), itemId] : drop(removed),
        forced: choice === "forced" ? [...drop(forced), itemId] : drop(forced),
      });
    },
    async deleteChat(id: string) {
      forgetChats([id]);
      await storage.deleteChat(id);
    },
    async setDraft(chatId: string, text: string) {
      set({ drafts: { ...state.drafts, [chatId]: text } });
      await save({ drafts: [{ chatId, text }] });
    },
    async branch(chatId: string, messageId: string): Promise<Chat> {
      await openChat(chatId);
      const chat = mustFindChat(chatId);
      const source = state.messages[chatId] ?? [];
      const now = Date.now();
      const id = newId();
      const ids = new Map<string, string>();
      const renew = (old: string) => ids.get(old) ?? ids.set(old, newId()).get(old)!;
      const messages = source.slice(0, source.findIndex((m) => m.id === messageId) + 1)
        .map((m) => ({ ...m, id: renew(m.id), chatId: id, status: m.status === "streaming" ? ("incomplete" as const) : m.status }));
      const old = scopeOf(chat);
      const scope: Scope = chat.projectId ? old : `chat:${id}`;
      // Outside a project, pins and files belong to the chat, so the branch gets its own copies.
      const own = !chat.projectId;
      const files = own ? (state.files[old] ?? []).map((f) => ({ ...f, id: renew(f.id), scope })) : [];
      const pins = own ? (state.pins[old] ?? []).map((p) => ({ ...p, id: newId(), scope, messageId: p.messageId && (ids.get(p.messageId) ?? null) })) : [];
      const move = (list: string[]) => list.map((item) => {
        const [base, part] = item.split("#");
        return (ids.get(base!) ?? base!) + (part === undefined ? "" : `#${part}`);
      });
      const branch: Chat = { ...chat, id, title: `${chat.title} (branch)`, createdAt: now, updatedAt: now, packState: null, removed: move(chat.removed), forced: move(chat.forced) };
      await save({ chats: [branch], messages, files, pins });
      set({
        chats: [...state.chats, branch], messages: { ...state.messages, [id]: messages }, drafts: { ...state.drafts, [id]: "" },
        ...(own ? { files: { ...state.files, [scope]: files }, pins: { ...state.pins, [scope]: pins } } : {}),
      });
      return branch;
    },

    /** Sends one message as exactly one AI request. Returns a problem to show, or null. */
    async send(chatId: string, text: string) {
      if (!text.trim()) return null;
      return ask(chatId, text, (messages) => ({
        history: messages,
        change: (m) => m,
        userMessage: { id: newId(), chatId, order: 0, role: "user", content: text, createdAt: Date.now(), status: "complete" },
      }));
    },
    stop,
    /** Asks the last question again. Only ever called by a click, because it uses another request. */
    async retry(chatId: string, modelId?: string) {
      await openChat(chatId);
      const all = state.messages[chatId] ?? [];
      const at = all.findLastIndex((m) => m.role === "user");
      const question = all[at];
      if (!question) return null;
      return ask(chatId, question.content, () => ({
        history: all.slice(0, at),
        // Tries with text stay readable. Empty ones are replaced.
        change: (m) => m.filter((x, i) => i <= at || x.content).map((x, i) => (i > at ? { ...x, superseded: true } : x)),
      }), modelId);
    },

    addPin: (chatId: string, text: string, messageId: string | null) => addPinTo(scopeOf(mustFindChat(chatId)), text, messageId),
    addPinTo,
    async removePin(scope: Scope, id: string) {
      await save({ deletePins: [id] });
      set({ pins: { ...state.pins, [scope]: (state.pins[scope] ?? []).filter((p) => p.id !== id) } });
    },
    async addFile(scope: Scope, name: string, text: string): Promise<StoredFile> {
      const problem = fileProblem(name, text);
      if (problem) throw new Error(problem);
      await openScope(scope);
      const file: StoredFile = { id: newId(), scope, name, text, size: new TextEncoder().encode(text).length, blockedModels: [], createdAt: Date.now() };
      await save({ files: [file] });
      set({ files: { ...state.files, [scope]: [...(state.files[scope] ?? []), file] } });
      return file;
    },
    async updateFile(file: StoredFile) {
      set({ files: { ...state.files, [file.scope]: (state.files[file.scope] ?? []).map((f) => (f.id === file.id ? file : f)) } });
      await save({ files: [file] });
    },
    async deleteFile(scope: Scope, id: string) {
      await save({ deleteFiles: [id] });
      set({ files: { ...state.files, [scope]: (state.files[scope] ?? []).filter((f) => f.id !== id) } });
    },

    async createProject(name: string, instructions = ""): Promise<Project> {
      const project = { id: newId(), name: name.trim() || "Untitled project", instructions, createdAt: Date.now() };
      await save({ projects: [project] });
      set({ projects: [...state.projects, project] });
      return project;
    },
    async saveProject(project: Project) {
      set({ projects: state.projects.map((p) => (p.id === project.id ? project : p)) });
      await save({ projects: [project] });
    },
    async deleteProject(id: string) {
      forgetChats(state.chats.filter((c) => c.projectId === id).map((c) => c.id));
      set({ projects: state.projects.filter((p) => p.id !== id), pins: without(state.pins, `project:${id}`), files: without(state.files, `project:${id}`) });
      await storage.deleteProject(id);
    },

    async updateSettings(change: Partial<Settings>) {
      const settings = { ...state.settings, ...change };
      set({ settings });
      await save({ settings });
    },
    loadUsage: () => storage.loadUsage(),
    search: (text: string) => storage.searchMessages(text),
    exportAll: () => storage.exportAll(),
    async deleteAll() {
      for (const controller of runs.values()) controller.abort();
      await storage.deleteAll();
      set({ ...EMPTY, ready: true, models: state.models, status: state.status });
    },
  };
}
