import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Chat, Message, Note, Pin, Project, Scope, Settings, Storage, StoredFile, Touched, UsageRecord } from "./types";

interface Schema extends DBSchema {
  projects: { key: string; value: Project };
  chats: { key: string; value: Chat; indexes: { projectId: string } };
  messages: { key: string; value: Message; indexes: { chatId: string } };
  pins: { key: string; value: Pin; indexes: { scope: string } };
  files: { key: string; value: StoredFile; indexes: { scope: string } };
  notes: { key: string; value: Note; indexes: { scope: string } };
  usage: { key: string; value: UsageRecord };
  drafts: { key: string; value: { chatId: string; text: string } };
  settings: { key: string; value: Partial<Settings> };
}
const STORES = ["projects", "chats", "messages", "pins", "files", "notes", "usage", "drafts", "settings"] as const;

export function createIndexedDbStorage(name = "syntavi"): Storage {
  let opening: Promise<IDBPDatabase<Schema>> | null = null;
  const open = () =>
    (opening ??= openDB<Schema>(name, 2, {
      upgrade(db, from) {
        if (from < 2) db.createObjectStore("notes", { keyPath: "id" }).createIndex("scope", "scope");
        if (from >= 1) return;
        db.createObjectStore("projects", { keyPath: "id" });
        db.createObjectStore("chats", { keyPath: "id" }).createIndex("projectId", "projectId");
        db.createObjectStore("messages", { keyPath: "id" }).createIndex("chatId", "chatId");
        db.createObjectStore("pins", { keyPath: "id" }).createIndex("scope", "scope");
        db.createObjectStore("files", { keyPath: "id" }).createIndex("scope", "scope");
        db.createObjectStore("usage", { keyPath: "id" });
        db.createObjectStore("drafts", { keyPath: "chatId" });
        db.createObjectStore("settings");
      },
      // A tab with a newer version of the site needs this one to let go.
      blocking(_current, _blocked, event) {
        (event.target as IDBDatabase).close();
        opening = null;
      },
    }).catch((error: unknown) => {
      opening = null;
      throw error;
    }));

  const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(`${name}-changes`);
  // Lets test programs exit. Browsers don't have unref.
  (channel as { unref?: () => void } | null)?.unref?.();
  const tellOtherTabs = (touched: Touched) => channel?.postMessage(touched);

  const writeAll = async () => (await open()).transaction(STORES, "readwrite");
  type Tx = Awaited<ReturnType<typeof writeAll>>;

  const deleteScope = async (tx: Tx, scope: Scope) => {
    for (const store of ["pins", "files", "notes"] as const)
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
      const [pins, files, notes] = await Promise.all([db.getAllFromIndex("pins", "scope", scope), db.getAllFromIndex("files", "scope", scope), db.getAllFromIndex("notes", "scope", scope)]);
      const byAge = (a: { createdAt: number }, b: { createdAt: number }) => a.createdAt - b.createdAt;
      return { pins: pins.sort(byAge), files: files.sort(byAge), notes: notes.sort(byAge) };
    },
    async loadUsage() {
      return (await (await open()).getAll("usage")).sort((a, b) => a.at - b.at);
    },
    async save(changes) {
      const tx = await writeAll();
      try {
        for (const store of ["projects", "chats", "usage"] as const)
          for (const value of changes[store] ?? []) void tx.objectStore(store).put(value as never);
        for (const [store, patches] of [["projects", changes.patchProjects], ["chats", changes.patchChats]] as const)
          for (const { id, change } of patches ?? []) {
            const saved = await tx.objectStore(store).get(id);
            if (saved) void tx.objectStore(store).put({ ...saved, ...change } as never);
          }
        if (changes.patchSettings) {
          const saved = await tx.objectStore("settings").get("settings");
          void tx.objectStore("settings").put({ ...saved, ...changes.patchSettings }, "settings");
        }
        const chatExists = async (id: string) => (await tx.objectStore("chats").getKey(id)) !== undefined;
        const scopeExists = async (scope: Scope) => {
          const [kind, id] = scope.split(":") as ["project" | "chat", string];
          return (await tx.objectStore(kind === "project" ? "projects" : "chats").getKey(id)) !== undefined;
        };
        for (const store of ["messages", "drafts"] as const)
          for (const value of changes[store] ?? []) if (await chatExists(value.chatId)) void tx.objectStore(store).put(value as never);
        for (const store of ["pins", "files", "notes"] as const)
          for (const value of changes[store] ?? []) if (await scopeExists(value.scope)) void tx.objectStore(store).put(value as never);
        for (const id of changes.deleteMessages ?? []) void tx.objectStore("messages").delete(id);
        for (const { id } of changes.deletePins ?? []) void tx.objectStore("pins").delete(id);
        for (const { id } of changes.deleteFiles ?? []) void tx.objectStore("files").delete(id);
        for (const { id } of changes.deleteNotes ?? []) void tx.objectStore("notes").delete(id);
        await tx.done;
      } catch (error) {
        tx.done.catch(() => {}); // the same failure, already being reported
        throw error;
      }
      if (Object.keys(changes).some((key) => key !== "drafts" && key !== "usage"))
        tellOtherTabs({
          chatIds: [...new Set([...(changes.messages ?? []).map((m) => m.chatId), ...(changes.patchChats ?? []).map((c) => c.id)])],
          scopes: [...new Set([...(changes.pins ?? []), ...(changes.files ?? []), ...(changes.notes ?? []), ...(changes.deleteNotes ?? []), ...(changes.deletePins ?? []), ...(changes.deleteFiles ?? [])].map((x) => x.scope))],
        });
    },
    async deleteChat(chatId) {
      const tx = await writeAll();
      await deleteChatIn(tx, chatId);
      await tx.done;
      tellOtherTabs({ chatIds: [chatId], scopes: [] });
    },
    async deleteProject(projectId) {
      const tx = await writeAll();
      for (const chatId of await tx.objectStore("chats").index("projectId").getAllKeys(projectId)) await deleteChatIn(tx, chatId);
      await deleteScope(tx, `project:${projectId}`);
      void tx.objectStore("projects").delete(projectId);
      await tx.done;
      tellOtherTabs({ chatIds: [], scopes: [] });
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
      return { app: "Syntavi", version: 2, ...Object.fromEntries(STORES.map((store, i) => [store, all[i]])) };
    },
    async deleteAll() {
      const tx = await writeAll();
      for (const store of STORES) void tx.objectStore(store).clear();
      await tx.done;
      tellOtherTabs({ chatIds: [], scopes: [], everything: true });
    },
    onChange(listener) {
      channel?.addEventListener("message", (event) => listener(event.data as Touched));
    },
  };
}
