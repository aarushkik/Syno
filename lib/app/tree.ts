import type { Message } from "@/lib/storage/types";

// Editing a question or asking again adds another version next to the old one, so nothing is overwritten.
// Every message points to the one before it, and the chat shows one path through them.

const START = "start";
export const parentKey = (message: Message) => message.parentId ?? START;

/** Fills in links for chats saved before versions existed. Returns the same list if nothing is missing. */
export function linkMessages(messages: Message[]): Message[] {
  if (messages.every((m) => m.parentId !== undefined)) return messages;
  let last: string | null = null;
  let question: string | null = null;
  return messages.map((m) => {
    const parentId: string | null = m.parentId !== undefined ? m.parentId : m.superseded ? question : last;
    if (!m.superseded) last = m.id;
    if (m.role === "user") question = m.id;
    return { ...m, parentId };
  });
}

function childrenOf(messages: Message[]): Map<string, Message[]> {
  const known = new Set(messages.map((m) => m.id));
  const children = new Map<string, Message[]>();
  for (const m of messages) {
    // A link to a missing message counts as the start, so the message can still be read.
    const key = m.parentId && known.has(m.parentId) ? m.parentId : START;
    children.set(key, [...(children.get(key) ?? []), m]);
  }
  return children;
}

/** The messages to show and send: the chosen version at each step, or the newest one. */
export function activePath(messages: Message[], choices: Record<string, string>): Message[] {
  const children = childrenOf(messages);
  const path: Message[] = [];
  const seen = new Set<string>();
  let key = START;
  for (;;) {
    const options = children.get(key);
    const next = options?.find((m) => m.id === choices[key]) ?? options?.at(-1);
    if (!next || seen.has(next.id)) break;
    seen.add(next.id);
    path.push(next);
    key = next.id;
  }
  // Damaged links could hide everything. Then show the messages in order instead.
  return path.length || !messages.length ? path : messages;
}

/** All versions of a message, oldest first, including itself. */
export const versionsOf = (messages: Message[], message: Message): Message[] =>
  messages.filter((m) => parentKey(m) === parentKey(message));
