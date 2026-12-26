import type { ChatErrorCode, ChatRequest, ModelInfo, Status } from "@/lib/contract";
import type { NoteKind } from "@/lib/packer/types";
import type { Api } from "@/lib/client/api";
import type { AnswerPart, Chat, Message, Note, Pin, Project, Scope, Settings, Storage, StoredFile, Touched, UsageRecord } from "@/lib/storage/types";
import type { Locks } from "./locks";
import { projectExport, readImport } from "./transfer";
import type { ImportedChat } from "@/lib/import";
import { connectorById, type ConnectorSetup } from "@/lib/connectors";
import type { SavedPrompt } from "./prompts";
import type { StyleChoice } from "@/lib/style";
import { AUTO } from "@/lib/router";
import { fileProblem } from "./file-rules";
import { mergeParts, planPart, planSplit } from "@/lib/split";
import { answerTokens, planRequest, rankFor, scopeOf, type Planned } from "./request";
import { handoverFor } from "./handover";
import { activePath, parentKey } from "./tree";
import { pickSkill } from "@/lib/skills";
import { costOf, monthStart, repeatedStart } from "@/lib/models/cost";
import { detailsOf } from "@/lib/models/details";
import { estimateTokens } from "@/lib/packer/tokens";
import type { PackReportItem } from "@/lib/packer/types";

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
  notes: Partial<Record<Scope, Note[]>>;
  /** Chats that are waiting for or receiving an answer. */
  running: Record<string, true>;
  /** Models that just failed, and until when Auto mode avoids them. */
  resting: Record<string, number>;
};

export const DEFAULT_SETTINGS: Settings = {
  defaultModelId: null, level: "balanced", answerLength: "normal", theme: "system", welcomed: false,
  favorites: [], autoPreference: "balanced", autoPaid: false, takeOver: true, monthlyLimit: null, sidebarOpen: true, panelOpen: false, festive: true, split: true, connectors: {}, style: null, prompts: [],
};
export const NEW_CHAT_TITLE = "New chat";

const EMPTY: State = {
  ready: false, storageProblem: null, models: null, modelsFailed: false, status: null, settings: DEFAULT_SETTINGS,
  projects: [], chats: [], messages: {}, drafts: {}, pins: {}, files: {}, notes: {}, running: {}, resting: {},
};
const SAVE_EVERY_MS = 400;
const newId = () => crypto.randomUUID();
/** The first line, cut between words when it is long. */
const titleFrom = (text: string) => {
  const line = text.trim().split("\n")[0]!.trim();
  return line.length <= 60 ? line : `${line.slice(0, 60).replace(/[\s,;:]+\S*$/, "")}…`;
};
const DELETED = "This chat was deleted in another tab.";
const without = <T>(record: Record<string, T>, key: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

/** Marks an answer that nobody is working on any more as cut off, including each unfinished part. */
const settle = (m: Message): Message => m.status !== "streaming" ? m
  : { ...m, status: "incomplete", ...(m.parts ? { parts: m.parts.map((p) => (p.status === "streaming" ? { ...p, status: "incomplete" as const } : p)) } : {}) };
/** The whole message, made from its parts. */
const joined = (parts: AnswerPart[]): Partial<Message> => ({ parts, content: mergeParts(parts), status: parts.every((p) => p.status === "complete") ? "complete" : "incomplete" });

const KEEP_VERSIONS = 10;
const REST_MS = 5 * 60_000;
/** Problems that a different AI may not have. Never "refused": another AI isn't a way around a no. */
const WORTH_ANOTHER_AI = new Set<ChatErrorCode>(["daily_limit", "rate_limit", "model_down", "too_long"]);

/** Where a request goes in the chat. */
type Plan = (path: Message[], all: Message[]) => {
  /** The messages before the question. */
  history: Message[];
  /** A new question, or the id of an existing one to answer again. */
  question: Pick<Message, "id" | "content" | "parentId"> | string;
  /** Empty tries that the new answer replaces. */
  drop?: string[];
};

/** The file parts in a request, grouped by file. */
function sourcesOf(report: PackReportItem[], files: StoredFile[]): NonNullable<Message["sources"]> {
  return files.flatMap((f) => {
    const lines = report.filter((i) => i.fileId === f.id && i.sent).map((i) => i.label.split(", lines ").at(-1)!);
    return lines.length ? [{ fileId: f.id, name: f.name, version: f.version, lines: lines.join(", ") }] : [];
  });
}

export type Workspace = ReturnType<typeof createWorkspace>;

/** The app's data and everything that can be done to it. No UI code. */
export function createWorkspace(storage: Storage, api: Api, locks: Locks) {
  let state = EMPTY;
  const listeners = new Set<() => void>();
  const runs = new Map<string, AbortController>();

  const set = (change: Partial<State>) => {
    state = { ...state, ...change };
    for (const listener of listeners) listener();
  };
  /** The last request of each chat, to measure how much the next one repeats. */
  const lastSent = new Map<string, { modelId: string; messages: ChatRequest["messages"] }>();
  const pathOf = (chatId: string) => activePath(state.messages[chatId] ?? [], findChat(chatId)?.choices ?? {});
  let edits = 0;
  const reportStorageProblem = (error: unknown) => {
    const full = error instanceof DOMException && error.name === "QuotaExceededError";
    set({ storageProblem: full
      ? "This browser's storage is full, so your last change wasn't saved. Export your data in Settings, then delete old chats or files to make room."
      : "Your last change wasn't saved. Reload the page. If this keeps happening, check that the browser allows this site to save data." });
  };
  const save: Storage["save"] = async (changes) => {
    edits++;
    try {
      await storage.save(changes);
      if (state.storageProblem) set({ storageProblem: null });
    } catch (error) {
      reportStorageProblem(error);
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
    await save({ patchChats: [{ id, change }] });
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
      const { pins, files, notes } = await storage.loadScope(scope);
      set({ pins: { ...state.pins, [scope]: pins }, files: { ...state.files, [scope]: files }, notes: { ...state.notes, [scope]: notes } });
    }
  };
  const openChat = async (chatId: string) => {
    const chat = findChat(chatId);
    if (!chat) return;
    await openScope(scopeOf(chat));
    if (!state.messages[chatId]) {
      const { messages, draft } = await readChat(chatId);
      if (state.messages[chatId] || !findChat(chatId)) return;
      set({ messages: { ...state.messages, [chatId]: messages }, drafts: { ...state.drafts, [chatId]: draft } });
    }
  };

  /** Nobody should have to know the models to start, so Auto chooses unless a person picked one. */
  const firstModel = () => state.models?.find((m) => m.id === state.settings.defaultModelId)?.id ?? (state.models?.length ? AUTO : "");
  const lockName = (chatId: string) => `syntavi-answer-${chatId}`;
  /** Runs work that adds messages, unless another tab is already adding some to this chat. */
  const withLock = async (chatId: string, work: () => Promise<string | null>): Promise<string | null> => {
    let problem: string | null = null;
    let ran = false;
    // Another tab may hold the lock for a moment just to look at it, so try a few times.
    for (let i = 0; i < 3 && !ran; i++) {
      if (i) await new Promise((r) => setTimeout(r, 50));
      ran = await locks.tryRun(lockName(chatId), async () => { problem = await work(); });
    }
    return ran ? problem : "This chat is getting an answer in another tab. Wait for it to finish, then send.";
  };
  const readChat = async (chatId: string) => {
    const { messages, draft } = await storage.loadChat(chatId);
    if (!messages.some((m) => m.status === "streaming")) return { messages, draft };
    if (await locks.isHeld(lockName(chatId))) {
      // Another tab is still receiving this answer. Look again when it finishes or closes.
      void locks.whenFree(lockName(chatId)).then(() => reload({ chatIds: [chatId], scopes: [] })).catch(() => {});
      return { messages, draft };
    }
    // Nobody is working on it, so a refresh or a closed tab cut it off.
    return { messages: messages.map(settle), draft };
  };

  /** Brings in what another tab saved. Never touches drafts or an answer arriving in this tab. */
  const reload = async ({ chatIds, scopes, everything }: Touched): Promise<void> => {
    const editsBefore = edits;
    const { projects, chats, settings } = await storage.loadWorkspace();
    const openChats = Object.keys(state.messages).filter((id) => (everything || chatIds.includes(id)) && !state.running[id] && chats.some((c) => c.id === id));
    const openScopes = (Object.keys(state.pins) as Scope[]).filter((scope) => everything || scopes.includes(scope));
    const readChats = await Promise.all(openChats.map(async (id) => [id, (await readChat(id)).messages] as const));
    const readScopes = await Promise.all(openScopes.map(async (scope) => [scope, await storage.loadScope(scope)] as const));
    // If this tab saved something meanwhile, what was just read may be old.
    if (edits !== editsBefore) return reload({ chatIds, scopes, ...(everything ? { everything } : {}) });
    const gone = Object.keys(state.messages).filter((id) => !chats.some((c) => c.id === id));
    if (gone.length) forgetChats(gone);
    set({
      projects: projects.sort((a, b) => a.createdAt - b.createdAt), chats, settings: { ...DEFAULT_SETTINGS, ...settings },
      messages: { ...state.messages, ...Object.fromEntries(readChats.filter(([id]) => !state.running[id] && state.messages[id])) },
      pins: { ...state.pins, ...Object.fromEntries(readScopes.map(([scope, s]) => [scope, s.pins])) },
      files: { ...state.files, ...Object.fromEntries(readScopes.map(([scope, s]) => [scope, s.files])) },
      notes: { ...state.notes, ...Object.fromEntries(readScopes.map(([scope, s]) => [scope, s.notes])) },
    });
  };

  /** Reads a chat fresh from storage, so a request never misses what another tab just added. */
  const readLatest = async (chatId: string) => {
    const [{ projects, chats, settings }, { messages }] = await Promise.all([storage.loadWorkspace(), storage.loadChat(chatId)]);
    const chat = chats.find((c) => c.id === chatId);
    if (!chat) return forgetChats([chatId]);
    const scope = scopeOf(chat);
    const { pins, files, notes } = await storage.loadScope(scope);
    set({
      projects: projects.sort((a, b) => a.createdAt - b.createdAt), chats, settings: { ...DEFAULT_SETTINGS, ...settings },
      messages: { ...state.messages, [chatId]: messages.map(settle) },
      pins: { ...state.pins, [scope]: pins }, files: { ...state.files, [scope]: files }, notes: { ...state.notes, [scope]: notes },
    });
  };

  /** Makes one AI request and saves the answer as it arrives. Returns a problem to show, or null. */
  const ask = async (chatId: string, ...rest: [text: string, plan: Plan, modelId?: string, picks?: Record<number, string>]): Promise<string | null> => {
    if (state.running[chatId]) return null;
    // Locked before anything slow, so a double click can't send twice.
    set({ running: { ...state.running, [chatId]: true } });
    const controller = new AbortController();
    runs.set(chatId, controller);
    try {
      return await withLock(chatId, async () => {
        const problem = await answerInto(controller, chatId, ...rest);
        const [, , modelId, picks] = rest;
        if (!problem && !modelId && !picks && !controller.signal.aborted) await finishElsewhere(controller, chatId);
        return problem;
      });
    } finally {
      runs.delete(chatId);
      set({ running: without(state.running, chatId) as State["running"] });
      void refreshStatus();
    }
  };

  /** When the app is picking and an AI stops, one other AI finishes the answer. What the first one wrote is kept as a version. */
  const finishElsewhere = async (controller: AbortController, chatId: string) => {
    const chat = findChat(chatId);
    const path = pathOf(chatId);
    const cut = path.at(-1);
    const question = path.at(-2);
    if (!chat || chat.modelId !== AUTO || !state.settings.takeOver || !cut?.error || !question || !WORTH_ANOTHER_AI.has(cut.error.code)) return;
    const { code } = cut.error;
    const failed = state.models?.find((m) => m.id === cut.modelId);
    const history = path.slice(0, -2);
    const able = rankFor(state, chat, question.content, history).map((r) => r.model)
      .filter((m) => m.id !== cut.modelId && (code !== "too_long" || m.contextTokens > (failed?.contextTokens ?? 0)));
    // One company's models often share a limit or an outage.
    const next = able.find((m) => m.provider !== failed?.provider) ?? able[0];
    if (next) await answerInto(controller, chatId, question.content, () => ({ history, question: question.id, drop: cut.content ? [] : [cut.id] }), next.id);
  };

  type Ready = Extract<Planned, { ok: true }>;
  type Ending = Pick<Message, "status" | "error" | "usage">;
  /** One AI request that has its money set aside and is ready to go. */
  type Job = { cancel: () => Promise<void>; run: (signal: AbortSignal, onText: (content: string) => void) => Promise<{ content: string; ending: Ending }> };

  /** Sets aside the most a request could cost. Returns a problem to show if it can't be sent. */
  const prepare = async (chat: Chat, { model, packed }: Ready, repeatedTokens: number): Promise<Job | string> => {
    const now = Date.now();
    const requestId = newId();
    const maxOutputTokens = answerTokens(model, state.settings.answerLength);
    const details = detailsOf(model);
    const most = costOf(model, details, packed.sentTokens, maxOutputTokens);
    const limit = state.settings.monthlyLimit;
    if (limit !== null && most === null) return `The price of ${model.name} isn't known, so your spending limit can't cover it. Pick another model, or turn the limit off in Settings.`;
    let usage: UsageRecord = {
      id: requestId, at: now, chatId: chat.id, projectId: chat.projectId, modelId: model.id, modelName: model.name, provider: model.provider,
      sentTokens: packed.sentTokens, fullTokens: packed.fullTokens, repeatedTokens, outputTokens: null,
      cost: most, ...(most !== null ? { reserved: most } : {}), outcome: "running",
    };
    // Free models never touch the limit, so they keep working when it is used up.
    if (!(await reserve(usage, model.free ? null : limit)))
      return "This message could go over your monthly spending limit. Pick a free model, or raise the limit in Settings.";
    const finishUsage = async (change: Partial<UsageRecord>) => {
      const { reserved: _, ...rest } = usage;
      usage = { ...rest, ...change };
      await save({ usage: [usage] });
    };
    return {
      cancel: () => finishUsage({ cost: 0, outcome: "failed" }).catch(() => {}),
      async run(signal, onText) {
        let content = "";
        let ending: Ending = { status: "incomplete" };
        let reported: Pick<UsageRecord, "reportedInput" | "reportedOutput"> = {};
        if (!signal.aborted) {
          for await (const event of api.chat({ chatId: chat.id, requestId, modelId: model.id, messages: packed.messages, maxOutputTokens }, signal)) {
            if (signal.aborted) break;
            if (event.type === "text") {
              content += event.text;
              onText(content);
            } else if (event.type === "error") {
              const { type: _, ...error } = event;
              ending = { status: "incomplete", error };
              if (error.code === "model_down" || error.code === "rate_limit")
                set({ resting: { ...state.resting, [model.id]: Date.now() + Math.max(REST_MS, (error.retryAfterSeconds ?? 0) * 1000) } });
            } else {
              ending = { status: "complete" };
              // Missing numbers stay missing. They are never shown as zero.
              if (event.inputTokens !== undefined) reported = { reportedInput: event.inputTokens, ...(event.outputTokens !== undefined ? { reportedOutput: event.outputTokens } : {}) };
            }
          }
        }
        const outputTokens = estimateTokens(content);
        // An error before any text is counted as free here. The company may still see it differently.
        const cost = ending.error && !content ? (most === null ? null : 0) : costOf(model, details, reported.reportedInput ?? packed.sentTokens, reported.reportedOutput ?? outputTokens);
        ending.usage = { sentTokens: packed.sentTokens, fullTokens: packed.fullTokens, repeatedTokens, cost, ...reported, seconds: (Date.now() - now) / 1000 };
        await finishUsage({ cost, outputTokens, ...reported, outcome: ending.error ? "failed" : ending.status === "complete" ? "complete" : "stopped" }).catch(() => {});
        return { content, ending };
      },
    };
  };

  /** Shows an answer as it grows and saves it now and then, starting with the first words. */
  const liveReply = (chatId: string, id: string) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let started = false;
    const saveNow = async (ending: Partial<Message> = {}) => {
      const current = state.messages[chatId]?.find((m) => m.id === id);
      if (current && findChat(chatId)) await save({ messages: [{ ...current, ...ending }] });
    };
    return {
      update(change: Partial<Message>) {
        patchMessage(chatId, id, change);
        timer ??= setTimeout(() => {
          timer = undefined;
          saveNow().catch(() => {}); // already shown as a storage problem
        }, started ? SAVE_EVERY_MS : 0);
        started = true;
      },
      /** Saved before it is shown as finished, so a quick refresh can't lose it. */
      async finish(ending: Partial<Message>) {
        clearTimeout(timer);
        await saveNow(ending).finally(() => patchMessage(chatId, id, ending));
      },
    };
  };

  const answerInto = async (
    controller: AbortController, chatId: string, text: string, plan: Plan, modelId?: string, picks?: Record<number, string>,
  ): Promise<string | null> => {
    try {
      await openChat(chatId);
      await readLatest(chatId);
      if (!findChat(chatId)) return DELETED;
      const chat = mustFindChat(chatId);
      const before = state.messages[chatId] ?? [];
      const { history, question, drop = [] } = plan(pathOf(chatId), before);
      const split = picks ? planSplit(state, chat, text, history, picks) : null;
      if (split?.problem) return split.problem;
      const plans = split ? split.parts.map((p) => p.planned) : [planRequest(state, chat, text, history, modelId)];
      const jobs: Job[] = [];
      const giveUp = () => Promise.all(jobs.map((job) => job.cancel()));
      const last = lastSent.get(chatId);
      for (const planned of plans) {
        if (!planned.ok) return planned.problem;
        const job = await prepare(chat, planned, repeatedStart(!split && last?.modelId === planned.model.id ? last.messages : null, planned.packed.messages));
        // Every part has to fit before any of them is sent.
        if (typeof job === "string") {
          await giveUp();
          return job;
        }
        jobs.push(job);
      }
      const [first] = plans as Ready[];
      const { model, packed, autoReason } = first!;
      const now = Date.now();

      const order = (before.at(-1)?.order ?? 0) + 1;
      const userMessage: Message | null = typeof question === "string" ? null : { ...question, chatId, order, role: "user", createdAt: now, status: "complete" };
      const questionId = typeof question === "string" ? question : question.id;
      const skill = pickSkill(text, chat.skill);
      const sources = sourcesOf(packed.report, state.files[scopeOf(chat)] ?? []);
      const handover = split ? null : handoverFor({ modelId: model.id, modelName: model.name, questionId, history, all: before, report: packed.report, files: sources.length });
      const reply: Message = {
        id: newId(), chatId, order: order + 1, role: "assistant", content: "", createdAt: now, status: "streaming", modelId: model.id, modelName: model.name, parentId: questionId,
        ...(split
          ? {
              modelName: "Several models",
              parts: split.parts.map(({ title, text, shared, planned }) => ({ title, text, shared, modelId: planned.model!.id, modelName: planned.model!.name, content: "", status: "streaming" as const })),
              split: { sentTokens: split.sentTokens, oneModelTokens: split.oneModelTokens, everyModelTokens: split.everyModelTokens, models: split.models },
            }
          : { ...(handover ? { handover } : {}), ...(autoReason ? { autoReason } : {}), ...(skill ? { skill: skill.name } : {}), ...(sources.length ? { sources } : {}) }),
      };
      const added = [...(userMessage ? [userMessage] : []), reply];
      const after = [...before.filter((m) => !drop.includes(m.id)), ...added];
      // The newest version shows by default, so a choice only needs updating where one was made.
      const choices = { ...chat.choices };
      for (const m of added) delete choices[parentKey(m)];
      const change: Partial<Chat> = {
        updatedAt: now, choices, ...(split ? {} : { packState: packed.state }),
        ...(chat.title === NEW_CHAT_TITLE && userMessage ? { title: titleFrom(text) } : {}),
      };
      const isDraft = userMessage && state.drafts[chatId] === text;
      try {
        await save({
          patchChats: [{ id: chatId, change }], messages: added, deleteMessages: drop,
          ...(isDraft ? { drafts: [{ chatId, text: "" }] } : {}),
        });
      } catch (error) {
        await giveUp();
        throw error;
      }
      if (!split) lastSent.set(chatId, { modelId: model.id, messages: packed.messages });
      if (!findChat(chatId)) return null;
      set({
        chats: state.chats.map((c) => (c.id === chatId ? { ...c, ...change } : c)),
        messages: { ...state.messages, [chatId]: after },
        // Only clears what was sent. Anything typed since then stays.
        ...(isDraft && state.drafts[chatId] === text ? { drafts: { ...state.drafts, [chatId]: "" } } : {}),
      });
      const typed = state.drafts[chatId];
      if (isDraft && typed) await save({ drafts: [{ chatId, text: typed }] });

      const live = liveReply(chatId, reply.id);
      if (!split) {
        const { content, ending } = await jobs[0]!.run(controller.signal, (text) => live.update({ content: text }));
        await live.finish({ content, ...ending });
        return null;
      }
      let parts = reply.parts!;
      const patchPart = (at: number, change: Partial<AnswerPart>) => { parts = parts.map((p, i) => (i === at ? { ...p, ...change } : p)); };
      await Promise.all(jobs.map(async (job, i) => {
        const { content, ending } = await job.run(controller.signal, (text) => {
          patchPart(i, { content: text });
          live.update({ parts, content: mergeParts(parts) });
        });
        patchPart(i, { content, ...ending });
        live.update({ parts, content: mergeParts(parts) });
      }));
      await live.finish(joined(parts));
      return null;
    } catch (error) {
      // Only storage problems reach here. The api turns its own failures into events.
      const stuck = state.messages[chatId]?.find((m) => m.status === "streaming");
      if (stuck) patchMessage(chatId, stuck.id, settle(stuck));
      // The storage message is already at the top of the page, so don't repeat it here.
      return state.storageProblem ? null : "Something went wrong. Reload the page and try again.";
    }
  };

  const reserve = async (usage: UsageRecord, limit: number | null) => {
    try {
      return await storage.reserveUsage(usage, monthStart(usage.at), limit);
    } catch (error) {
      reportStorageProblem(error);
      throw error;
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
    let { messages, drafts, pins, files, notes } = state;
    for (const id of ids) {
      messages = without(messages, id);
      drafts = without(drafts, id);
      pins = without(pins, `chat:${id}`);
      files = without(files, `chat:${id}`);
      notes = without(notes, `chat:${id}`);
    }
    set({ chats: state.chats.filter((c) => !ids.includes(c.id)), messages, drafts, pins, files, notes });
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
      storage.onChange((touched) => void reload(touched).catch(() => {}));
      await Promise.all([loadModels(), refreshStatus()]);
      set({ ready: true });
    },
    loadModels,
    refreshStatus,
    openChat,
    openScope,

    /** Opens the empty chat that is already there, or makes one, so pressing New chat twice doesn't leave two. */
    async newChat(projectId: string | null): Promise<Chat> {
      const plain = state.chats.filter((c) => c.projectId === projectId && c.title === NEW_CHAT_TITLE && !c.archived && !c.starred && c.skill === "auto" && c.style === "auto");
      for (const { id } of plain) {
        await openChat(id);
        const chat = findChat(id);
        const own = `chat:${id}` as const;
        if (chat && state.messages[id]?.length === 0 && !state.drafts[id] && !state.files[own]?.length && !state.pins[own]?.length && !state.running[id]) {
          await patchChat(id, { modelId: firstModel() });
          return findChat(id)!;
        }
      }
      return this.createChat(projectId);
    },
    async createChat(projectId: string | null): Promise<Chat> {
      if (projectId) await openScope(`project:${projectId}`);
      // Later than every file the project already has, so none of them looks like it was added for this chat.
      const now = Math.max(Date.now(), ...(projectId ? state.files[`project:${projectId}`] ?? [] : []).map((f) => f.createdAt + 0.001));
      const modelId = firstModel();
      const chat: Chat = { id: newId(), projectId, title: NEW_CHAT_TITLE, modelId, createdAt: now, updatedAt: now, removed: [], forced: [], packState: null, archived: false, choices: {}, skill: "auto", style: "auto", starred: false };
      await save({ chats: [chat] });
      set({ chats: [...state.chats, chat], messages: { ...state.messages, [chat.id]: [] }, drafts: { ...state.drafts, [chat.id]: "" } });
      await openScope(scopeOf(chat));
      return chat;
    },
    renameChat: (id: string, title: string) => patchChat(id, { title: title.trim() || NEW_CHAT_TITLE }),
    starChat: (id: string, starred: boolean) => patchChat(id, { starred }),
    setStyle: (id: string, style: StyleChoice) => patchChat(id, { style }),
    setSkill: (id: string, skill: string) => patchChat(id, { skill }),
    archiveChat: (id: string, archived: boolean) => patchChat(id, { archived }),
    /** Shows another version of a message, with everything that followed it. */
    showVersion(chatId: string, messageId: string) {
      const message = state.messages[chatId]?.find((m) => m.id === messageId);
      return message ? patchChat(chatId, { choices: { ...mustFindChat(chatId).choices, [parentKey(message)]: message.id } }) : Promise.resolve();
    },
    /** Brings a message into view, choosing the versions that lead to it. */
    showMessage(chatId: string, messageId: string) {
      const messages = state.messages[chatId] ?? [];
      const choices = { ...mustFindChat(chatId).choices };
      const seen = new Set<string>();
      for (let m = messages.find((x) => x.id === messageId); m && !seen.has(m.id); m = messages.find((x) => x.id === m!.parentId)) {
        seen.add(m.id);
        choices[parentKey(m)] = m.id;
      }
      return patchChat(chatId, { choices });
    },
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
    /**
     * Moves a chat into a project, or out of one (null). A chat's own pins, files, and notes go with it.
     * What a project shares stays there, except pins made from this chat.
     */
    async moveChat(id: string, projectId: string | null) {
      await openChat(id);
      const chat = mustFindChat(id);
      if (chat.projectId === projectId || state.running[id]) return;
      const from = scopeOf(chat);
      const to = scopeOf({ ...chat, projectId });
      await openScope(to);
      const own = !chat.projectId;
      const said = new Set((state.messages[id] ?? []).map((m) => m.id));
      const move = <T extends { scope: Scope }>(lists: Partial<Record<Scope, T[]>>, goes: (item: T) => boolean) => {
        const moved = (lists[from] ?? []).filter(goes).map((item) => ({ ...item, scope: to }));
        return { moved, lists: { ...lists, [from]: (lists[from] ?? []).filter((item) => !goes(item)), [to]: [...(lists[to] ?? []), ...moved] } };
      };
      const pins = move(state.pins, (p) => own || (!!p.messageId && said.has(p.messageId)));
      const files = move(state.files, () => own);
      const notes = move(state.notes, () => own);
      set({ pins: pins.lists, files: files.lists, notes: notes.lists, chats: state.chats.map((c) => (c.id === id ? { ...c, projectId } : c)) });
      await save({ patchChats: [{ id, change: { projectId } }], pins: pins.moved, files: files.moved, notes: notes.moved, movedFrom: [from] });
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
      const source = pathOf(chatId);
      const now = Date.now();
      const id = newId();
      const ids = new Map<string, string>();
      const renew = (old: string) => ids.get(old) ?? ids.set(old, newId()).get(old)!;
      const messages = source.slice(0, source.findIndex((m) => m.id === messageId) + 1)
        .map((m, i, list) => ({ ...m, id: renew(m.id), chatId: id, parentId: i ? renew(list[i - 1]!.id) : null, status: m.status === "streaming" ? ("incomplete" as const) : m.status }));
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
      const branch: Chat = { ...chat, id, title: `${chat.title} (branch)`, createdAt: now, updatedAt: now, packState: null, archived: false, starred: false, choices: {}, removed: move(chat.removed), forced: move(chat.forced) };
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
      return ask(chatId, text, (path) => ({ history: path, question: { id: newId(), content: text, parentId: path.at(-1)?.id ?? null } }));
    },
    /** Sends the prompt as separate parts, one AI request each, and joins the answers. Falls back to one message if there is nothing to split. */
    async sendSplit(chatId: string, text: string, picks: Record<number, string> = {}) {
      if (!text.trim()) return null;
      return ask(chatId, text, (path) => ({ history: path, question: { id: newId(), content: text, parentId: path.at(-1)?.id ?? null } }), undefined, picks);
    },
    /** Asks for one part of a split answer again. The other parts stay as they are. */
    async retryPart(chatId: string, messageId: string, at: number, modelId?: string): Promise<string | null> {
      if (state.running[chatId]) return null;
      set({ running: { ...state.running, [chatId]: true } });
      const controller = new AbortController();
      runs.set(chatId, controller);
      try {
        return await withLock(chatId, async () => {
          await openChat(chatId);
          await readLatest(chatId);
          const chat = findChat(chatId);
          const message = state.messages[chatId]?.find((m) => m.id === messageId);
          const part = message?.parts?.[at];
          if (!chat || !message || !part) return DELETED;
          const path = pathOf(chatId);
          const question = path.findIndex((m) => m.id === message.parentId);
          const planned = planPart(state, chat, part, path.slice(0, Math.max(0, question)), modelId ?? part.modelId, message.parts!.length);
          if (!planned.ok) return planned.problem;
          const job = await prepare(chat, planned, 0);
          if (typeof job === "string") return job;
          let parts = message.parts!;
          const patch = (change: Partial<AnswerPart>) => { parts = parts.map((p, i) => (i === at ? { ...p, ...change } : p)); };
          const { error: _, usage: __, ...clean } = part;
          parts = parts.map((p, i) => (i === at ? { ...clean, content: "", status: "streaming", modelId: planned.model.id, modelName: planned.model.name } : p));
          const live = liveReply(chatId, messageId);
          live.update({ parts, status: "streaming" });
          const { content, ending } = await job.run(controller.signal, (text) => {
            patch({ content: text });
            live.update({ parts, content: mergeParts(parts) });
          });
          patch({ content, ...ending });
          await live.finish(joined(parts));
          return null;
        });
      } catch {
        return state.storageProblem ? null : "Something went wrong. Reload the page and try again.";
      } finally {
        runs.delete(chatId);
        set({ running: without(state.running, chatId) as State["running"] });
        void refreshStatus();
      }
    },
    /** Sends a changed question as a new version. The old one, and what followed it, stays in the chat. */
    async edit(chatId: string, messageId: string, text: string) {
      if (!text.trim()) return null;
      return ask(chatId, text, (path, all) => {
        const at = path.findIndex((m) => m.id === messageId);
        const old = all.find((m) => m.id === messageId);
        return { history: at < 0 ? path : path.slice(0, at), question: { id: newId(), content: text, parentId: old?.parentId ?? null } };
      });
    },
    /** Asks a question again and keeps the earlier answers. Only ever called by a click, because it uses another request. */
    async regenerate(chatId: string, answerId: string, modelId?: string) {
      await openChat(chatId);
      const path = pathOf(chatId);
      const at = path.findLastIndex((m, i) => m.role === "user" && i < Math.max(1, path.findIndex((x) => x.id === answerId)));
      const question = path[at];
      if (!question) return null;
      return ask(chatId, question.content, (_, all) => ({
        history: path.slice(0, at), question: question.id,
        drop: all.filter((m) => m.parentId === question.id && m.role === "assistant" && !m.content).map((m) => m.id),
      }), modelId);
    },
    stop,
    /** Saves an answer copied from another AI. Makes no AI request. Returns a problem to show, or null. */
    async pasteAnswer(chatId: string, { question, answer, aiName }: { question: string; answer: string; aiName: string }): Promise<string | null> {
      if (!answer.trim()) return "Paste the answer first.";
      if (!aiName.trim()) return "Add the name of the AI that wrote it.";
      return withLock(chatId, async () => {
        await openChat(chatId);
        await readLatest(chatId);
        const chat = findChat(chatId);
        if (!chat) return DELETED;
        const now = Date.now();
        const before = state.messages[chatId] ?? [];
        const order = (before.at(-1)?.order ?? 0) + 1;
        const lastId = pathOf(chatId).at(-1)?.id ?? null;
        const questionId = newId();
        const base = { chatId, createdAt: now, status: "complete" as const };
        const added: Message[] = [
          ...(question.trim() ? [{ ...base, id: questionId, order, role: "user" as const, content: question, parentId: lastId }] : []),
          { ...base, id: newId(), order: order + 1, role: "assistant", parentId: question.trim() ? questionId : lastId, content: answer, modelName: aiName.trim().slice(0, 60) },
        ];
        const change = { updatedAt: now, ...(chat.title === NEW_CHAT_TITLE ? { title: titleFrom(question.trim() || `Answer from ${aiName.trim()}`) } : {}) };
        const clearDraft = !!question.trim() && state.drafts[chatId]?.trim() === question.trim();
        await save({ patchChats: [{ id: chatId, change }], messages: added, ...(clearDraft ? { drafts: [{ chatId, text: "" }] } : {}) });
        set({
          chats: state.chats.map((c) => (c.id === chatId ? { ...c, ...change } : c)),
          messages: { ...state.messages, [chatId]: [...before, ...added] },
          ...(clearDraft ? { drafts: { ...state.drafts, [chatId]: "" } } : {}),
        });
        return null;
      });
    },
    /** Answers the last question again. With a model, the chat also moves to it. */
    async retry(chatId: string, modelId?: string) {
      await openChat(chatId);
      if (state.running[chatId]) return null;
      const last = pathOf(chatId).at(-1);
      if (!last) return null;
      if (modelId) await patchChat(chatId, { modelId });
      return this.regenerate(chatId, last.role === "assistant" ? last.id : "");
    },

    addPin: (chatId: string, text: string, messageId: string | null) => addPinTo(scopeOf(mustFindChat(chatId)), text, messageId),
    addPinTo,
    async removePin(scope: Scope, id: string) {
      await save({ deletePins: [{ id, scope }] });
      set({ pins: { ...state.pins, [scope]: (state.pins[scope] ?? []).filter((p) => p.id !== id) } });
    },
    async addNote(scope: Scope, kind: NoteKind, text: string): Promise<Note> {
      await openScope(scope);
      const note: Note = { id: newId(), scope, kind, text, done: false, createdAt: Date.now() };
      await save({ notes: [note] });
      set({ notes: { ...state.notes, [scope]: [...(state.notes[scope] ?? []), note] } });
      return note;
    },
    async saveNote(note: Note) {
      set({ notes: { ...state.notes, [note.scope]: (state.notes[note.scope] ?? []).map((n) => (n.id === note.id ? note : n)) } });
      await save({ notes: [note] });
    },
    async deleteNote(scope: Scope, id: string) {
      await save({ deleteNotes: [{ id, scope }] });
      set({ notes: { ...state.notes, [scope]: (state.notes[scope] ?? []).filter((n) => n.id !== id) } });
    },
    /** Turns a connector on. Throws a message to show if what was typed is wrong. */
    async connect(id: string, setup: ConnectorSetup) {
      const connector = connectorById(id);
      const problem = connector ? connector.checkSetup?.(setup) : "This app isn't available.";
      if (problem) throw new Error(problem);
      await this.updateSettings({ connectors: { ...state.settings.connectors, [id]: setup } });
    },
    disconnect(id: string) {
      return this.updateSettings({ connectors: without(state.settings.connectors, id) });
    },
    /** Copies one item from a connected app into a project or chat as a file. */
    async attachItem(scope: Scope, connectorId: string, itemId: string, signal: AbortSignal = AbortSignal.timeout(20_000)): Promise<StoredFile> {
      const connector = connectorById(connectorId);
      const setup = state.settings.connectors[connectorId];
      if (!connector || !setup) throw new Error("Connect this app first.");
      const { name, text } = await connector.open(itemId, setup, signal);
      const file = { ...(await this.addFile(scope, name, text)), source: { connector: connectorId, item: itemId, title: `${connector.name}: ${name}` } };
      await this.updateFile(file);
      return file;
    },
    async addFile(scope: Scope, name: string, text: string): Promise<StoredFile> {
      const problem = fileProblem(name, text);
      if (problem) throw new Error(problem);
      await openScope(scope);
      // Files added in the same millisecond would come back in random order, so each is a hair later than the one before.
      const latest = Math.max(0, ...(state.files[scope] ?? []).map((f) => f.createdAt));
      const createdAt = Math.max(Date.now(), latest + 0.001);
      const file: StoredFile = { id: newId(), scope, name, text, size: new TextEncoder().encode(text).length, blockedModels: [], createdAt, folder: "", pinned: false, private: false, version: 1, history: [] };
      await save({ files: [file] });
      set({ files: { ...state.files, [scope]: [...(state.files[scope] ?? []), file] } });
      return file;
    },
    /** Saves new text for a file. The old text stays in its history. Throws a message to show if the file can't be used. */
    async replaceFile(file: StoredFile, name: string, text: string) {
      const problem = fileProblem(name, text);
      if (problem) throw new Error(problem);
      const history = [{ version: file.version, text: file.text, savedAt: Date.now() }, ...file.history].slice(0, KEEP_VERSIONS);
      await this.updateFile({ ...file, name, text, size: new TextEncoder().encode(text).length, version: file.version + 1, history });
    },
    async restoreFile(file: StoredFile, version: number) {
      const old = file.history.find((h) => h.version === version);
      if (old) await this.replaceFile(file, file.name, old.text);
    },
    async updateFile(file: StoredFile) {
      set({ files: { ...state.files, [file.scope]: (state.files[file.scope] ?? []).map((f) => (f.id === file.id ? file : f)) } });
      await save({ files: [file] });
    },
    async deleteFile(scope: Scope, id: string) {
      await save({ deleteFiles: [{ id, scope }] });
      set({ files: { ...state.files, [scope]: (state.files[scope] ?? []).filter((f) => f.id !== id) } });
    },

    async createProject(name: string, instructions = ""): Promise<Project> {
      const project = { id: newId(), name: name.trim() || "Untitled project", instructions, createdAt: Date.now(), archived: false, blockedProviders: [] };
      await save({ projects: [project] });
      set({ projects: [...state.projects, project] });
      return project;
    },
    archiveProject(id: string, archived: boolean) {
      return this.saveProject(id, { archived });
    },
    async saveProject(id: string, change: Partial<Omit<Project, "id" | "createdAt">>) {
      set({ projects: state.projects.map((p) => (p.id === id ? { ...p, ...change } : p)) });
      await save({ patchProjects: [{ id, change }] });
    },
    async deleteProject(id: string) {
      forgetChats(state.chats.filter((c) => c.projectId === id).map((c) => c.id));
      set({ projects: state.projects.filter((p) => p.id !== id), pins: without(state.pins, `project:${id}`), files: without(state.files, `project:${id}`), notes: without(state.notes, `project:${id}`) });
      await storage.deleteProject(id);
    },

    async updateSettings(change: Partial<Settings>) {
      set({ settings: { ...state.settings, ...change } });
      await save({ patchSettings: change });
    },
    /** Adds a prompt, or changes one that has an id. */
    async savePrompt(prompt: Omit<SavedPrompt, "id"> & { id?: string }): Promise<SavedPrompt> {
      const saved = { id: prompt.id ?? newId(), name: prompt.name.trim().slice(0, 60) || "Untitled", text: prompt.text };
      const { prompts } = state.settings;
      await this.updateSettings({ prompts: prompts.some((p) => p.id === saved.id) ? prompts.map((p) => (p.id === saved.id ? saved : p)) : [...prompts, saved] });
      return saved;
    },
    deletePrompt(id: string) {
      return this.updateSettings({ prompts: state.settings.prompts.filter((p) => p.id !== id) });
    },
    loadUsage: () => storage.loadUsage(),
    search: (text: string) => storage.searchMessages(text),
    exportAll: () => storage.exportAll(),
    exportProject: (id: string) => projectExport(storage, id),
    /** Adds the projects and chats from an export file. Throws a message to show if the file can't be used. */
    async importData(text: string) {
      const changes = readImport(text);
      const { projects = [], chats = [] } = changes;
      await save(changes);
      set({ projects: [...state.projects, ...projects], chats: [...state.chats, ...chats] });
      return { projects: projects.length, chats: chats.length, ...(projects[0] ? { projectId: projects[0].id } : {}) };
    },
    /** Saves chats brought in from other AI apps. Returns their new ids. */
    async importChats(imported: ImportedChat[], projectId: string | null = null): Promise<string[]> {
      const models = state.models ?? [];
      const wanted = state.settings.defaultModelId;
      const modelId = models.find((m) => m.id === wanted)?.id ?? (models.length ? AUTO : "");
      const messages: Message[] = [];
      const chats = imported.map((from): Chat => {
        const id = newId();
        let parentId: string | null = null;
        from.messages.forEach((m, order) => {
          const message: Message = { id: newId(), chatId: id, order, role: m.role, content: m.content, createdAt: from.at, status: "complete", parentId, ...(m.role === "assistant" ? { modelName: m.ai ?? from.from } : {}) };
          messages.push(message);
          parentId = message.id;
        });
        return { id, projectId, title: titleFrom(from.title), modelId, createdAt: from.at, updatedAt: Date.now(), removed: [], forced: [], packState: null, archived: false, choices: {}, skill: "auto", style: "auto", starred: false };
      });
      await save({ chats, messages });
      set({ chats: [...state.chats, ...chats] });
      return chats.map((c) => c.id);
    },
    /** Saves a finished chat with its pins. Makes no AI request. Returns its id. */
    async addChat(title: string, list: Omit<Message, "chatId" | "order" | "createdAt">[], pins: { text: string; messageId: string }[]): Promise<string> {
      const now = Date.now();
      const id = newId();
      const scope: Scope = `chat:${id}`;
      const chat: Chat = { id, projectId: null, title, modelId: AUTO, createdAt: now, updatedAt: now, removed: [], forced: [], packState: null, archived: false, choices: {}, skill: "auto", style: "auto", starred: false };
      await save({ chats: [chat], messages: list.map((m, order) => ({ ...m, chatId: id, order, createdAt: now })), pins: pins.map((p) => ({ ...p, id: newId(), scope, createdAt: now })) });
      set({ chats: [...state.chats, chat] });
      return id;
    },
    async deleteAll() {
      for (const controller of runs.values()) controller.abort();
      await storage.deleteAll();
      set({ ...EMPTY, ready: true, models: state.models, status: state.status });
    },
  };
}
