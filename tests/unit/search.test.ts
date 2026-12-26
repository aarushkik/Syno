import { describe, expect, it } from "vitest";
import { searchChats } from "@/lib/app/search";
import { activePath } from "@/lib/app/tree";
import type { Chat, Message } from "@/lib/storage/types";
import { setup } from "./helpers";

const chat = (id: string, title: string, updatedAt = 1) => ({ id, title, updatedAt }) as Chat;
const said = (id: string, chatId: string, content: string) => ({ id, chatId, content }) as Message;
const chats = [chat("a", "Science fair project", 1), chat("b", "Dinner ideas", 2), chat("c", "New chat", 3)];
const messages = [
  said("a1", "a", "Help me grow beans under colored light."),
  said("a2", "a", "Plant **12 beans** in cups, and measure them each day."),
  said("b1", "b", "What can I cook with rice and beans?"),
  said("c1", "c", "Explain photosynthesis simply"),
];
const find = (text: string) => searchChats(text, chats, messages);
const ids = (text: string) => find(text).map((h) => h.chatId);

describe("searching old chats", () => {
  it("finds words in any order, and from the title and the messages together", () => {
    expect(ids("fair science")).toEqual(["a"]);
    expect(ids("science beans")).toEqual(["a"]);
    expect(ids("rice science")).toEqual([]);
  });
  it("ignores small words, so you can type it how you'd say it", () => {
    expect(ids("the chat about my science fair")).toEqual(["a"]);
    expect(ids("the")).toEqual([]);
  });
  it("forgives a typo, but only when nothing matches exactly", () => {
    expect(ids("photosinthesis")).toEqual(["c"]);
    expect(ids("sceince fair")).toEqual(["a"]);
    expect(ids("bean")).toEqual(["b", "a"]);
    expect(ids("zzzzzz")).toEqual([]);
    expect(ids("cat")).toEqual([]);
  });
  it("points to the best message, and shows clean text around the match", () => {
    const [hit] = find("beans cups");
    expect(hit).toMatchObject({ chatId: "a", messageId: "a2", found: ["beans", "cups"] });
    expect(hit!.snippet).toContain("Plant 12 beans in cups");
    expect(searchChats("seeds", chats, [said("t", "a", "| Item | About |\n| --- | --- |\n| Seeds | $2 |")])[0]!.snippet).toBe("Item About Seeds $2");
  });
  it("puts a title match first, then the exact phrase, then the newest", () => {
    const more = [...chats, chat("d", "Beans", 0)];
    expect(searchChats("beans", more, messages).map((h) => h.chatId)).toEqual(["d", "b", "a"]);
    expect(find("rice and beans")[0]).toMatchObject({ chatId: "b", messageId: "b1" });
  });
  it("an odd search is only text", () => {
    expect(ids("(.*[")).toEqual([]);
    expect(ids("   ")).toEqual([]);
  });
});

it("a found message is shown even if it is in an older version of the chat", async () => {
  const { ws } = await setup();
  await ws.loadModels();
  const { id } = await ws.createChat(null);
  await ws.send(id, "First question");
  const first = ws.get().messages[id]![0]!;
  const oldAnswer = ws.get().messages[id]![1]!;
  await ws.edit(id, first.id, "Changed question");
  const path = () => activePath(ws.get().messages[id]!, ws.get().chats[0]!.choices).map((m) => m.id);
  expect(path()).not.toContain(oldAnswer.id);
  await ws.showMessage(id, oldAnswer.id);
  expect(path()).toEqual([first.id, oldAnswer.id]);
});
