import { z } from "zod";

export type ImportedMessage = { role: "user" | "assistant"; content: string; /** The AI that wrote it. */ ai?: string };
export type ImportedChat = { title: string; from: string; at: number; messages: ImportedMessage[] };

const ME = "you|me|user|human|i";
const AIS = "claude|chatgpt|gemini|copilot|grok|deepseek|perplexity|mistral|assistant|ai|gpt-?[\\w.]*";
const NAMES: Record<string, string> = { claude: "Claude", chatgpt: "ChatGPT", gemini: "Gemini", copilot: "Copilot", grok: "Grok", deepseek: "DeepSeek", perplexity: "Perplexity", mistral: "Mistral" };
/** A line that says who is speaking: "You said:", "**User:** hi", "## Claude", or "Human: hi". */
const SPEAKER = new RegExp(`^\\s*(?:#{1,6}\\s+(?<head>${ME}|${AIS})\\s*:?\\s*$|(?:\\*\\*|__)?(?<name>${ME}|${AIS})(?:\\s+(?:said|responded|replied))?\\s*:(?:\\*\\*|__)?\\s*(?<rest>.*)$)`, "i");

/** Reads a chat that was copied from another AI app. Null when the text is just a prompt. */
export function readPasted(text: string): ImportedMessage[] | null {
  const messages: (ImportedMessage & { lines: string[] })[] = [];
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const found = SPEAKER.exec(line)?.groups;
    const who = (found?.head ?? found?.name)?.toLowerCase();
    if (who) {
      const user = new RegExp(`^(?:${ME})$`).test(who);
      const ai = user ? undefined : NAMES[who] ?? (who.startsWith("gpt") ? "ChatGPT" : "Another AI");
      messages.push({ role: user ? "user" : "assistant", content: "", ...(ai ? { ai } : {}), lines: [found?.rest ?? ""] });
    } else if (messages.length) messages.at(-1)!.lines.push(line);
    // Text before the first speaker means this isn't a copied chat.
    else if (line.trim()) return null;
  }
  const full = messages.map(({ lines, ...m }) => ({ ...m, content: lines.join("\n").trim() })).filter((m) => m.content);
  return full.some((m) => m.role === "user") && full.some((m) => m.role === "assistant") ? full : null;
}

const WRONG = "This isn't a chat export file. Pick the conversations.json file from a Claude or ChatGPT data export.";

const claudeChat = z.object({
  name: z.string().nullish(), created_at: z.string().nullish(),
  chat_messages: z.array(z.object({ sender: z.string(), text: z.string().nullish(), content: z.array(z.object({ type: z.string().nullish(), text: z.string().nullish() })).nullish() })),
});
const gptChat = z.object({
  title: z.string().nullish(), create_time: z.number().nullish(), current_node: z.string().nullish(),
  mapping: z.record(z.string(), z.object({
    parent: z.string().nullish(),
    message: z.object({ author: z.object({ role: z.string() }), content: z.object({ parts: z.array(z.unknown()).nullish() }).nullish() }).nullish(),
  })),
});

function fromClaude(chat: z.infer<typeof claudeChat>): ImportedChat {
  const messages = chat.chat_messages.flatMap((m): ImportedMessage[] => {
    const blocks = (m.content ?? []).flatMap((c) => (c.type === "text" && c.text ? [c.text] : [])).join("\n\n");
    const content = (blocks || m.text || "").trim();
    return content ? [m.sender === "human" ? { role: "user", content } : { role: "assistant", content, ai: "Claude" }] : [];
  });
  return { title: chat.name?.trim() || "Chat from Claude", from: "Claude", at: Date.parse(chat.created_at ?? "") || Date.now(), messages };
}

function fromChatGpt(chat: z.infer<typeof gptChat>): ImportedChat {
  // The file is a tree of versions. Walk back from the last message that was shown.
  const messages: ImportedMessage[] = [];
  const seen = new Set<string>();
  for (let id = chat.current_node; id && !seen.has(id); id = chat.mapping[id]?.parent) {
    seen.add(id);
    const message = chat.mapping[id]?.message;
    const role = message?.author.role;
    const content = (message?.content?.parts ?? []).filter((p) => typeof p === "string").join("\n\n").trim();
    if (content && (role === "user" || role === "assistant")) messages.unshift(role === "user" ? { role, content } : { role, content, ai: "ChatGPT" });
  }
  return { title: chat.title?.trim() || "Chat from ChatGPT", from: "ChatGPT", at: chat.create_time ? chat.create_time * 1000 : Date.now(), messages };
}

/** Reads the conversations.json file from a Claude or ChatGPT data export. Throws a message to show if it can't. */
export function readChats(text: string): ImportedChat[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(WRONG);
  }
  const chats = (Array.isArray(json) ? json : []).flatMap((item): ImportedChat[] => {
    const claude = claudeChat.safeParse(item);
    if (claude.success) return [fromClaude(claude.data)];
    const gpt = gptChat.safeParse(item);
    return gpt.success ? [fromChatGpt(gpt.data)] : [];
  }).filter((c) => c.messages.length);
  if (!chats.length) throw new Error(WRONG);
  return chats;
}

const MAX_SHARED = 100_000;
/** Text sent by the browser button, as #/new?text=... It only fills the message box. A person still has to press Send. */
export function readSharedText(hash: string): string | null {
  if (!hash.startsWith("#/new?")) return null;
  const text = new URLSearchParams(hash.slice(6)).get("text")?.slice(0, MAX_SHARED);
  return text?.trim() && !text.includes("\uFFFD") ? text : null;
}
