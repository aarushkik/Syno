import type { Chat, Message, SearchHit } from "@/lib/storage/types";
import { forReading } from "./reading";

// Finds old chats the way people remember them: some of the words, in any order, maybe with a typo. No AI and nothing leaves the browser.

const SMALL = new Set("a an and the of to in on for with is was it my me i that this what about chat chats".split(" "));
const BEFORE = 30, AFTER = 60;

/** The words worth looking for. */
export function searchWords(text: string): string[] {
  const all = [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])];
  const big = all.filter((w) => !SMALL.has(w));
  return big.length ? big : all.filter((w) => w.length > 3);
}

/** One letter added, missing, or changed, or two neighbors swapped. */
function oneOff(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  const restA = a.slice(start), restB = b.slice(start);
  return restA.slice(1) === restB.slice(1) || restA === restB.slice(1) || restA.slice(1) === restB
    || (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2));
}
const near = (word: string, text: string) => (word.length < 5 ? undefined : text.match(/[\p{L}\p{N}]+/gu)?.find((other) => oneOff(word, other)));

/** Markdown marks would only be in the way of reading or matching. */
const plain = (text: string) => forReading(text, false).replace(/[*_`#|~]+|-{3,}/g, "").replace(/\s+/g, " ").trim();

type Find = (word: string, text: string) => string | undefined;

function look(find: Find, words: string[], phrase: string, chats: Chat[], messages: Map<string, Message[]>): SearchHit[] {
  const hits = chats.flatMap((chat) => {
    const title = chat.title.toLowerCase();
    const inTitle = words.filter((w) => find(w, title));
    const seen = new Set(inTitle);
    let best: { message: Message; text: string; found: string[]; score: number } | null = null;
    for (const message of messages.get(chat.id) ?? []) {
      const text = plain(message.content);
      const low = text.toLowerCase();
      const found = words.flatMap((w) => { const match = find(w, low); if (match) seen.add(w); return match ? [match] : []; });
      const score = found.length + (low.includes(phrase) ? 1 : 0);
      if (found.length && score > (best?.score ?? 0)) best = { message, text, found, score };
    }
    if (seen.size < words.length) return [];
    const at = best ? Math.min(...best.found.map((f) => best!.text.toLowerCase().indexOf(f))) : 0;
    const from = best ? best.text.lastIndexOf(" ", Math.max(0, at - BEFORE)) + 1 : 0;
    return [{
      rank: (inTitle.length === words.length ? 1_000 : 0) + (best?.score ?? 0), updatedAt: chat.updatedAt,
      hit: { chatId: chat.id, messageId: best?.message.id, found: best?.found ?? [], snippet: best ? `${from ? "…" : ""}${best.text.slice(from, at + AFTER)}` : "" },
    }];
  });
  return hits.sort((a, b) => b.rank - a.rank || b.updatedAt - a.updatedAt).map((h) => h.hit);
}

/** Chats that contain every word, best first. Spelling is only forgiven when nothing matches as typed. */
export function searchChats(text: string, chats: Chat[], messages: Message[]): SearchHit[] {
  const words = searchWords(text);
  if (!words.length) return [];
  const byChat = Map.groupBy(messages, (m) => m.chatId);
  const phrase = text.trim().toLowerCase();
  const exact = look((word, inside) => (inside.includes(word) ? word : undefined), words, phrase, chats, byChat);
  return exact.length ? exact : look((word, inside) => (inside.includes(word) ? word : near(word, inside)), words, phrase, chats, byChat);
}
