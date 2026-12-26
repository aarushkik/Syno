"use client";
import { Ban, Ellipsis, Pin as PinIcon, PinOff, Plus, Undo2, X } from "lucide-react";
import { useState } from "react";
import { readsText } from "@/lib/app/handover";
import type { Planned } from "@/lib/app/request";
import { aiColor } from "@/lib/models/brands";
import type { PackItemKind, PackReportItem } from "@/lib/packer/types";
import type { Chat, Scope } from "@/lib/storage/types";
import { FileList } from "./FileList";
import { about, run, useWs, ws } from "./hooks";
import { IconButton, Menu, type MenuItem } from "./ui";

const COLORS: Record<PackItemKind, string> = {
  system: "var(--ink)", project: "var(--ink)", note: "var(--part-note)", pin: "var(--pin)", summary: "var(--part-summary)", message: "var(--part-message)", file: "var(--part-file)", skill: "var(--part-summary)", new: "var(--accent)",
};
const SHOW_AT_ONCE = 40;
const GROUPS: [title: string, kinds: PackItemKind[]][] = [
  ["Goes every time", ["new", "pin", "note", "project", "skill", "system"]],
  ["From this chat", ["summary", "message"]],
  ["From files", ["file"]],
];
/** Hides Markdown symbols in a short preview. What is sent keeps them. */
const plain = (text: string) => text.replace(/\*\*|`+|(?:^|\s)#{1,6}(?=\s)/g, "");
/** Reasons that only repeat what the headings say. */
const OBVIOUS = /^(?:Always sent|Everything fits|Pinned, so|A project note, so)/;

type Props = { chat: Chat; scope: Scope; planned: Planned | null; noAi: boolean; soFar: string | null; /** Titles of the parts when the prompt is split. */ parts: string[]; part: number; onPart: (part: number) => void; onClose: () => void };

export function SendPanel({ chat, scope, planned, noAi, soFar, parts, part, onPart, onClose }: Props) {
  const messages = useWs((s) => s.messages[chat.id]);
  const models = useWs((s) => s.models);
  const packed = planned?.packed;
  const model = planned?.model;
  const heading = (
    <div className="flex items-start justify-between gap-2">
      <h2 className="font-serif text-xl font-semibold">What gets sent</h2>
      <IconButton label="Close" icon={X} className="-mr-2 -mt-1" onClick={onClose} />
    </div>
  );
  if (!packed || !model) return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:w-[22rem]">
      {heading}
      <p className="mt-1 text-sm">{noAi ? "Nothing. No AI is connected here. Handoff shows you the exact text before you copy it." : planned && !planned.ok ? planned.problem : "Pick a model to see this."}</p>
      <FileList scope={scope} chat={chat} />
    </div>
  );

  const { report, limit, sentTokens, fullTokens } = packed;
  const going = report.filter((i) => i.sent || (i.required && !packed.ok));
  const out = report.filter((i) => !i.sent && !i.required);
  /** Answers show who wrote them, in that AI's color. */
  const look = (item: PackReportItem) => {
    const message = item.kind === "message" ? messages?.find((m) => m.id === item.id) : undefined;
    return message?.role === "assistant"
      ? { label: message.modelName ?? item.label, color: aiColor(models?.find((m) => m.id === message.modelId)?.provider, message.modelName) }
      : { label: item.label, color: COLORS[item.kind] };
  };
  const row = (item: PackReportItem) => <Row key={item.id} item={item} {...look(item)} chat={chat} scope={scope} />;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:w-[22rem]" data-testid="send-panel">
      {heading}
      {parts.length > 0 && (
        <label className="mb-3 mt-1 block text-sm font-medium">Your prompt is split. Showing
          <select className="field mt-1 py-1.5 text-sm" value={part} onChange={(e) => onPart(Number(e.target.value))}>{parts.map((title, i) => <option key={i} value={i}>Part {i + 1}: {title}</option>)}</select>
        </label>
      )}
      <p className="mt-1">{packed.ok ? readsText(model.name, report) : <strong className="text-bad">{packed.problem}</strong>}</p>

      <div className="mt-4 flex h-3 overflow-hidden rounded-full border border-edge bg-page" role="img"
        aria-label={packed.ok ? `The request is ${about((sentTokens / limit) * 100)}% full.` : "The request doesn't fit."}
        style={packed.ok ? undefined : { background: "repeating-linear-gradient(45deg, var(--bad-soft) 0 8px, var(--page) 8px 16px)", borderColor: "var(--bad)" }}>
        {packed.ok && going.map((item) => {
          const { label, color } = look(item);
          return <span key={item.id} title={`${label}: ${about(item.tokens)} tokens`} className="h-full shrink-0" style={{ width: `${(item.tokens / limit) * 100}%`, minWidth: item.kind === "pin" ? 4 : 1, background: color }} />;
        })}
      </div>
      <p className="mt-1.5 text-sm text-soft">
        <strong className="text-ink">{packed.ok ? `About ${sentTokens.toLocaleString("en-US")}` : "Too big"}</strong> of {limit.toLocaleString("en-US")} tokens. {packed.ok && (fullTokens > sentTokens ? `Sending everything would be ${about(fullTokens)}.` : "Everything fits.")}
      </p>

      {GROUPS.map(([title, kinds]) => {
        const items = kinds.flatMap((kind) => going.filter((i) => i.kind === kind));
        return items.length > 0 && (
          <section key={title} aria-label={title}>
            <h3 className="mt-6 border-b border-edge pb-1 font-serif text-sm font-semibold italic">{title}</h3>
            <List items={items} row={row} />
          </section>
        );
      })}
      {out.length > 0 && (
        <section aria-label="Staying here">
          <h3 className="mt-6 border-b border-dashed border-edge pb-1 font-serif text-sm font-semibold italic">Staying here <span className="font-normal text-soft">({out.length} not sent)</span></h3>
          <List items={out} row={row} />
        </section>
      )}
      <FileList scope={scope} chat={chat} />
      <p className="mt-8 text-xs text-soft">{soFar && <>{soFar}. </>}Sizes are estimates. In English, a token is about 4 letters. <a href="#/settings/saving" className="text-accent underline">Change the saving level</a></p>
    </div>
  );
}

function List({ items, row }: { items: PackReportItem[]; row: (item: PackReportItem) => React.ReactNode }) {
  const [count, setCount] = useState(SHOW_AT_ONCE);
  return (
    <>
      <ul>{items.slice(0, count).map(row)}</ul>
      {items.length > count && <button className="link mt-1" onClick={() => setCount(count + 100)}>Show more ({items.length - count} left)</button>}
    </>
  );
}

function Row({ item, label, color, chat, scope }: { item: PackReportItem; label: string; color: string; chat: Chat; scope: Scope }) {
  const choose = (choice: "removed" | "forced" | null) => run(ws.setChoice(chat.id, item.id, choice));
  // A choice made for the whole file is changed in the file list below.
  const wholeFile = !!item.fileId && (chat.removed.includes(item.fileId) || chat.forced.includes(item.fileId));
  const open = !item.required && !item.reason.startsWith("You blocked") && !wholeFile;
  const choices: MenuItem[] = [
    ...(item.kind === "pin" ? [{ label: "Unpin", icon: PinOff, onSelect: () => run(ws.removePin(scope, item.id)) }] : []),
    ...(open && item.choice ? [{ label: "Undo my choice", icon: Undo2, onSelect: () => choose(null) }] : []),
    ...(open && !item.choice && item.sent ? [{ label: "Don't send", icon: Ban, hint: "It stays in your chat", onSelect: () => choose("removed") }] : []),
    ...(open && !item.choice && item.kind !== "summary" ? [{ label: "Always send", icon: Plus, hint: "Even when the chat gets long", onSelect: () => choose("forced") }] : []),
    ...(open && item.kind === "message" && item.choice !== "removed" ? [{ label: "Pin", icon: PinIcon, hint: "Every AI will remember it", onSelect: () => {
      const message = ws.get().messages[chat.id]?.find((m) => m.id === item.id);
      if (message) run(ws.addPin(chat.id, message.content, message.id));
    } }] : []),
  ];
  return (
    <li data-kind={item.kind} data-sent={item.sent} className="flex items-start gap-2 border-b border-line py-2">
      <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full border" style={{ background: item.sent ? color : "transparent", borderColor: item.kind === "pin" ? "var(--ink)" : color }} />
      <div className="min-w-0 flex-1 text-sm" title={`${about(item.tokens)} tokens`}>
        <p className="truncate font-semibold">{label}</p>
        <p className={`line-clamp-1 wrap-anywhere ${item.sent ? "" : "text-soft"}`}>{item.kind === "pin" ? <mark className="bg-pin px-1 text-on-pin">{item.preview}</mark> : plain(item.preview)}</p>
        {!OBVIOUS.test(item.reason) && <p className="mt-0.5 text-xs text-soft">{item.reason}</p>}
      </div>
      {choices.length > 0 && <Menu label={`Choices for ${label}: ${item.preview}`} icon={Ellipsis} className="icon-btn -my-0.5 size-8" items={choices} />}
    </li>
  );
}
