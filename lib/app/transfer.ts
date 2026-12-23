import { z } from "zod";
import type { Changes, Scope, Storage } from "@/lib/storage/types";
import { ERROR_CODES } from "@/lib/validate";

const VERSION = 2;
const NOT_OURS = "This isn't a Syntavi export file. Pick a file made with “Export project” or “Export all data”.";
const DAMAGED = "This export file is damaged, so nothing was imported. Export it again and try once more.";

const id = z.string().min(1).max(200);
const time = z.number().nonnegative();
const scope = z.templateLiteral([z.enum(["project", "chat"]), ":", id]) as unknown as z.ZodType<Scope>;

const fileSchema = z.object({
  app: z.literal("Syntavi"),
  version: z.number().int(),
  projects: z.array(z.object({ id, name: z.string(), instructions: z.string(), createdAt: time })),
  chats: z.array(z.object({
    id, projectId: id.nullable(), title: z.string(), modelId: z.string(), createdAt: time, updatedAt: time,
    removed: z.array(z.string()), forced: z.array(z.string()),
  })),
  messages: z.array(z.object({
    id, chatId: id, order: z.number(), role: z.enum(["user", "assistant"]), content: z.string(), createdAt: time,
    status: z.enum(["complete", "streaming", "incomplete"]), modelId: z.string().optional(), modelName: z.string().optional(),
    error: z.object({ code: z.enum(ERROR_CODES), message: z.string(), retryAfterSeconds: z.number().optional() }).optional(),
    superseded: z.boolean().optional(),
  })).default([]),
  pins: z.array(z.object({ id, scope, text: z.string(), messageId: id.nullable(), createdAt: time })).default([]),
  notes: z.array(z.object({ id, scope, kind: z.enum(["goal", "decision", "todo"]), text: z.string(), done: z.boolean(), createdAt: time })).default([]),
  files: z.array(z.object({ id, scope, name: z.string(), text: z.string(), blockedModels: z.array(z.string()), createdAt: time })).default([]),
  drafts: z.array(z.object({ chatId: id, text: z.string() })).default([]),
});
type ExportFile = z.infer<typeof fileSchema>;

/** Everything in one project, and nothing from anywhere else. */
export async function projectExport(storage: Storage, projectId: string): Promise<ExportFile> {
  const all = fileSchema.parse(await storage.exportAll());
  const chats = all.chats.filter((c) => c.projectId === projectId);
  const chatIds = new Set(chats.map((c) => c.id));
  const mine = (x: { scope: Scope }) => x.scope === `project:${projectId}`;
  const inside = (x: { chatId: string }) => chatIds.has(x.chatId);
  return {
    app: "Syntavi", version: VERSION, projects: all.projects.filter((p) => p.id === projectId), chats,
    messages: all.messages.filter(inside), drafts: all.drafts.filter(inside),
    pins: all.pins.filter(mine), notes: all.notes.filter(mine), files: all.files.filter(mine),
  };
}

/** Checks an export file and turns it into new items. Everything gets a new id, so nothing saved is replaced. */
export function readImport(text: string): Changes {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(NOT_OURS);
  }
  if (typeof json !== "object" || json === null || (json as { app?: unknown }).app !== "Syntavi") throw new Error(NOT_OURS);
  if (Number((json as { version?: unknown }).version) > VERSION) throw new Error("This file was made by a newer version of Syntavi. Update this one first.");
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) throw new Error(DAMAGED);
  const data = parsed.data;
  if (!data.projects.length && !data.chats.length) throw new Error("This file has no projects or chats in it.");

  const ids = new Map<string, string>();
  for (const item of [...data.projects, ...data.chats, ...data.messages, ...data.files]) ids.set(item.id, crypto.randomUUID());
  const projectIds = new Set(data.projects.map((p) => p.id));
  const chatIds = new Set(data.chats.map((c) => c.id));
  const known = (s: Scope) => {
    const [kind, owner] = splitScope(s);
    return (kind === "project" ? projectIds : chatIds).has(owner);
  };
  const moveScope = (s: Scope): Scope => {
    const [kind, owner] = splitScope(s);
    return `${kind}:${ids.get(owner)!}`;
  };
  const moveChoices = (list: string[]) => list.map((item) => {
    const [base, part] = item.split("#");
    return (ids.get(base!) ?? base!) + (part === undefined ? "" : `#${part}`);
  });
  const owned = <T extends { id: string; scope: Scope }>(list: T[]) => list.filter((x) => known(x.scope)).map((x) => ({ ...x, id: ids.get(x.id) ?? crypto.randomUUID(), scope: moveScope(x.scope) }));

  return {
    projects: data.projects.map((p) => ({ ...p, id: ids.get(p.id)! })),
    chats: data.chats.map((c) => ({
      ...c, id: ids.get(c.id)!, projectId: c.projectId && projectIds.has(c.projectId) ? ids.get(c.projectId)! : null,
      removed: moveChoices(c.removed), forced: moveChoices(c.forced), packState: null,
    })),
    messages: data.messages.filter((m) => chatIds.has(m.chatId)).map((m) => ({
      ...m, id: ids.get(m.id)!, chatId: ids.get(m.chatId)!, status: m.status === "streaming" ? "incomplete" : m.status,
    })) as Changes["messages"] & object,
    drafts: data.drafts.filter((d) => chatIds.has(d.chatId)).map((d) => ({ ...d, chatId: ids.get(d.chatId)! })),
    pins: owned(data.pins).map((p) => ({ ...p, messageId: p.messageId && (ids.get(p.messageId) ?? null) })),
    notes: owned(data.notes),
    files: owned(data.files).map((f) => ({ ...f, size: new TextEncoder().encode(f.text).length })),
  };
}

const splitScope = (s: Scope) => [s.slice(0, s.indexOf(":")), s.slice(s.indexOf(":") + 1)] as ["project" | "chat", string];
