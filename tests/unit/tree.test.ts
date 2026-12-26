import { describe, expect, it } from "vitest";
import { activePath, linkMessages, versionsOf } from "@/lib/app/tree";
import type { Message } from "@/lib/storage/types";

const m = (id: string, role: "user" | "assistant", order: number, parentId?: string | null, extra: Partial<Message> = {}): Message =>
  ({ id, chatId: "c", order, role, content: id, createdAt: 0, status: "complete", ...(parentId === undefined ? {} : { parentId }), ...extra }) as Message;
const ids = (list: Message[]) => list.map((x) => x.id);

describe("versions inside a chat", () => {
  const all = [m("q1", "user", 1, null), m("a1", "assistant", 2, "q1"), m("q2", "user", 3, "a1"), m("a2", "assistant", 4, "q2"), m("q2b", "user", 5, "a1"), m("a2b", "assistant", 6, "q2b")];
  it("shows the newest version unless another was chosen", () => {
    expect(ids(activePath(all, {}))).toEqual(["q1", "a1", "q2b", "a2b"]);
    expect(ids(activePath(all, { a1: "q2" }))).toEqual(["q1", "a1", "q2", "a2"]);
  });
  it("lists the versions of a message in order", () => {
    expect(ids(versionsOf(all, all[4]!))).toEqual(["q2", "q2b"]);
    expect(ids(versionsOf(all, all[0]!))).toEqual(["q1"]);
  });
  it("ignores a choice that no longer exists", () => {
    expect(ids(activePath(all, { a1: "gone" }))).toEqual(["q1", "a1", "q2b", "a2b"]);
  });
  it("links chats saved before versions existed, keeping replaced tries as other versions", () => {
    const old = [m("q1", "user", 1), m("bad", "assistant", 2, undefined, { superseded: true }), m("a1", "assistant", 3), m("q2", "user", 4)];
    const linked = linkMessages(old);
    expect(ids(activePath(linked, {}))).toEqual(["q1", "a1", "q2"]);
    expect(ids(versionsOf(linked, linked[2]!))).toEqual(["bad", "a1"]);
  });
  it("never loops or loses messages if the links are damaged", () => {
    const broken = linkMessages([m("a", "user", 1, "b"), m("b", "user", 2, "a"), m("c", "user", 3, "missing")]);
    expect(ids(activePath(broken, {})).length).toBeGreaterThan(0);
  });
});
