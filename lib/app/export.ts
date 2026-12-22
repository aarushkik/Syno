import type { Chat, Message } from "@/lib/storage/types";

export function exportChatMarkdown(chat: Chat, messages: Message[]): string {
  const parts = messages
    .filter((m) => m.content)
    .map((m) => {
      const notes = [m.status !== "complete" && "Incomplete", m.superseded && "earlier try"].filter(Boolean).join(", ");
      const who = m.role === "user" ? "You" : (m.modelName ?? "AI");
      return `## ${who}${notes ? ` (${notes})` : ""}\n\n${m.content}`;
    });
  return [`# ${chat.title}`, ...parts].join("\n\n") + "\n";
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export const safeFileName = (title: string) => title.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 60) || "chat";
