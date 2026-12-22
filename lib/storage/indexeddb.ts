import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Chat, Message, Pin, Project, Scope, Settings, Storage, StoredFile, UsageRecord } from "./types";

interface Schema extends DBSchema {
  projects: { key: string; value: Project };
  chats: { key: string; value: Chat; indexes: { projectId: string } };
  messages: { key: string; value: Message; indexes: { chatId: string } };
  pins: { key: string; value: Pin; indexes: { scope: string } };
  files: { key: string; value: StoredFile; indexes: { scope: string } };
  usage: { key: string; value: UsageRecord };
  drafts: { key: string; value: { chatId: string; text: string } };
  settings: { key: string; value: Settings };
}
const STORES = ["projects", "chats", "messages", "pins", "files", "usage", "drafts", "settings"] as const;

export function createIndexedDbStorage(name = "syntavi"): Storage {
  let opening: Promise<IDBPDatabase<Schema>> | null = null;
  const open = () =>
    (opening ??= openDB<Schema>(name, 1, {
      upgrade(db) {
        db.createObjectStore("projects", { keyPath: "id" });
        db.createObjectStore("chats", { keyPath: "id" }).createIndex("projectId", "projectId");
        db.createObjectStore("messages", { keyPath: "id" }).createIndex("chatId", "chatId");
        db.createObjectStore("pins", { keyPath: "id" }).createIndex("scope", "scope");
        db.createObjectStore("files", { keyPath: "id" }).createIndex("scope", "scope");
        db.createObjectStore("usage", { keyPath: "id" });
        db.createObjectStore("drafts", { keyPath: "chatId" });
        db.createObjectStore("settings");
      },
    }).catch((error: unknown) => {
      opening = null;
      throw error;
    }));

  const writeAll = async () => (await open()).transaction(STORES, "readwrite");
  type Tx = Awaited<ReturnType<typeof writeAll>>;

  const deleteScope = async (tx: Tx, scope: Scope) => {
    for (const store of ["pins", "files"] as const)
      for (const key of await tx.objectStore(store).index("scope").getAllKeys(scope)) void tx.objectStore(store).delete(key);
  };
  const deleteChatIn = async (tx: Tx, chatId: string) => {
    for (const key of await tx.objectStore("messages").index("chatId").getAllKeys(chatId)) void tx.objectStore("messages").delete(key);
    await deleteScope(tx, `chat:${chatId}`);
    void tx.objectStore("drafts").delete(chatId);
    void tx.objectStore("chats").delete(chatId);
  };

  return {
    async loadWorkspace() {
      const db = await open();
      const [projects, chats, settings] = await Promise.all([db.getAll("projects"), db.getAll("chats"), db.get("settings", "settings")]);
      return { projects, chats, settings: settings ?? null };
    },
    async loadChat(chatId) {
      const db = await open();
      const [messages, draft] = await Promise.all([db.getAllFromIndex("messages", "chatId", chatId), db.get("drafts", chatId)]);
      return { messages: messages.sort((a, b) => a.order - b.order), draft: draft?.text ?? "" };
    },
    async loadScope(scope) {
      const db = await open();
      const [pins, files] = await Promise.all([db.getAllFromIndex("pins", "scope", scope), db.getAllFromIndex("files", "scope", scope)]);
      const byAge = (a: { createdAt: number }, b: { createdAt: number }) => a.createdAt - b.createdAt;
      return { pins: pins.sort(byAge), files: files.sort(byAge) };
    },
    async loadUsage() {
      return (await (await open()).getAll("usage")).sort((a, b) => a.at - b.at);
    },
    async save(changes) {
      const tx = await writeAll();
      for (const store of ["projects", "chats", "messages", "pins", "files", "usage", "drafts"] as const)
        for (const value of changes[store] ?? []) void tx.objectStore(store).put(value as never);
      if (changes.settings) void tx.objectStore("settings").put(changes.settings, "settings");
      for (const id of changes.deleteMessages ?? []) void tx.objectStore("messages").delete(id);
      for (const id of changes.deletePins ?? []) void tx.objectStore("pins").delete(id);
      for (const id of changes.deleteFiles ?? []) void tx.objectStore("files").delete(id);
      await tx.done;
    },
    async deleteChat(chatId) {
      const tx = await writeAll();
      await deleteChatIn(tx, chatId);
      await tx.done;
    },
    async deleteProject(projectId) {
      const tx = await writeAll();
      for (const chatId of await tx.objectStore("chats").index("projectId").getAllKeys(projectId)) await deleteChatIn(tx, chatId);
      await deleteScope(tx, `project:${projectId}`);
      void tx.objectStore("projects").delete(projectId);
      await tx.done;
    },
    async searchMessages(text) {
      const needle = text.trim().toLowerCase();
      if (!needle) return [];
      const hits = new Map<string, string>();
      let cursor = await (await open()).transaction("messages").store.openCursor();
      while (cursor) {
        const { chatId, content } = cursor.value;
        const at = content.toLowerCase().indexOf(needle);
        if (at >= 0 && !hits.has(chatId)) hits.set(chatId, content.slice(Math.max(0, at - 30), at + needle.length + 50).replace(/\s+/g, " "));
        cursor = await cursor.continue();
      }
      return [...hits].map(([chatId, snippet]) => ({ chatId, snippet }));
    },
    async exportAll() {
      const db = await open();
      const all = await Promise.all(STORES.map((store) => db.getAll(store)));
      return { app: "Syntavi", version: 1, ...Object.fromEntries(STORES.map((store, i) => [store, all[i]])) };
    },
    async deleteAll() {
      const tx = await writeAll();
      for (const store of STORES) void tx.objectStore(store).clear();
      await tx.done;
    },
  };
}
