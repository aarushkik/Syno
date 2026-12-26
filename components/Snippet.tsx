/** Text from a chat with the words you searched for in bold. */
export function Snippet({ text, found }: { text: string; found: string[] }) {
  const parts: { text: string; match: boolean }[] = [];
  const low = text.toLowerCase();
  let at = 0;
  while (at < text.length) {
    const next = found.map((word) => ({ word, i: low.indexOf(word, at) })).filter((m) => m.i >= 0).sort((a, b) => a.i - b.i)[0];
    if (!next) break;
    parts.push({ text: text.slice(at, next.i), match: false }, { text: text.slice(next.i, next.i + next.word.length), match: true });
    at = next.i + next.word.length;
  }
  parts.push({ text: text.slice(at), match: false });
  return <>{parts.map((p, i) => (p.match ? <strong key={i} className="font-semibold text-ink">{p.text}</strong> : p.text))}</>;
}

/** The address of a chat, opened at the message that was found. */
export const hitPath = (hit: { chatId: string; messageId: string | undefined }) => `/chat/${hit.chatId}${hit.messageId ? `?m=${hit.messageId}` : ""}`;
