"use client";
import { X } from "lucide-react";
import { useState } from "react";
import type { Planned } from "@/lib/app/request";
import type { PackItemKind, PackReportItem } from "@/lib/packer/types";
import type { Chat, Scope } from "@/lib/storage/types";
import { FileList } from "./FileList";
import { about, run, ws } from "./hooks";
import { IconButton } from "./ui";

const COLORS: Record<PackItemKind, string> = {
  system: "var(--ink)", project: "var(--ink)", note: "var(--part-note)", pin: "var(--pin)", summary: "var(--part-summary)", message: "var(--part-message)", file: "var(--part-file)", skill: "var(--part-summary)", new: "var(--accent)",
};
const SHOW_AT_ONCE = 40;

type Props = { chat: Chat; scope: Scope; planned: Planned | null; noAi: boolean; soFar: string | null; /** Titles of the parts when the prompt is split. */ parts: string[]; part: number; onPart: (part: number) => void; onClose: () => void };

export function SendPanel({ chat, scope, planned, noAi, soFar, parts, part, onPart, onClose }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const packed = planned?.packed;
  const model = planned?.model;
  const heading = (
    <div className="flex items-start justify-between gap-2">
      <h2 className="text-xl font-bold">What gets sent</h2>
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
  const share = Math.round((sentTokens / limit) * 100);
  const row = (item: PackReportItem) => <Row key={item.id} item={item} chat={chat} scope={scope} active={active === item.id} onActive={setActive} />;

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:w-[22rem]" data-testid="send-panel">
      {heading}
      <p className="text-sm text-soft">To {model.name} ({model.provider}) with your next message</p>
      {soFar && <p className="mt-1 text-sm">{soFar}</p>}
      {parts.length > 0 && (
        <label className="mt-3 block text-sm font-medium">Your prompt is split. Showing
          <select className="field mt-1 py-1.5 text-sm" value={part} onChange={(e) => onPart(Number(e.target.value))}>{parts.map((title, i) => <option key={i} value={i}>Part {i + 1}: {title}</option>)}</select>
        </label>
      )}

      <div className="mt-4 flex h-14 overflow-hidden rounded-md border-2 border-ink bg-page" role="img"
        aria-label={packed.ok ? `The request is ${about(share)}% full.` : "The request doesn't fit."}
        style={packed.ok ? undefined : { background: "repeating-linear-gradient(45deg, var(--bad-soft) 0 8px, var(--page) 8px 16px)", borderColor: "var(--bad)" }}>
        {packed.ok && going.map((item) => (
          <span key={item.id} onMouseEnter={() => setActive(item.id)} onMouseLeave={() => setActive(null)} title={`${item.label}: ${about(item.tokens)} tokens`}
            className="h-full shrink-0 border-r border-page transition-opacity" style={{ width: `${(item.tokens / limit) * 100}%`, minWidth: item.kind === "pin" ? 5 : 1, background: COLORS[item.kind], opacity: active && active !== item.id ? 0.35 : 1 }} />
        ))}
      </div>
      <p className="mt-2"><strong className="text-lg">{packed.ok ? `About ${sentTokens.toLocaleString("en-US")}` : "Too big"}</strong> of {limit.toLocaleString("en-US")} tokens</p>
      <p className="text-sm text-soft">
        {packed.ok ? (fullTokens > sentTokens ? `Sending everything would be ${about(fullTokens)}.` : "Everything fits, so nothing is left out.") : packed.problem} Sizes are estimates. A token is about 4 letters. <a href="#/settings" className="text-accent underline">Change the saving level</a>
      </p>

      <h3 className="mt-6 border-b-2 border-ink pb-1 font-bold">{packed.ok ? "Going" : "Must be sent"} <span className="font-normal text-soft">({going.length})</span></h3>
      <List items={going} row={row} />
      {out.length > 0 && (
        <>
          <h3 className="mt-6 border-b-2 border-dashed border-edge pb-1 font-bold">Staying here <span className="font-normal text-soft">({out.length})</span></h3>
          <List items={out} row={row} />
        </>
      )}
      <FileList scope={scope} chat={chat} />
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

function Row({ item, chat, scope, active, onActive }: { item: PackReportItem; chat: Chat; scope: Scope; active: boolean; onActive: (id: string | null) => void }) {
  const choose = (choice: "removed" | "forced" | null) => run(ws.setChoice(chat.id, item.id, choice));
  // A choice made for the whole file is changed in the file list below.
  const wholeFile = !!item.fileId && (chat.removed.includes(item.fileId) || chat.forced.includes(item.fileId));
  const isBlocked = item.reason.startsWith("You blocked");
  const name = `${item.label}: ${item.preview}`;
  return (
    <li data-kind={item.kind} data-sent={item.sent} onMouseEnter={() => onActive(item.id)} onMouseLeave={() => onActive(null)}
      className={`border-b border-line py-2.5 ${active ? "bg-page" : ""}`}>
      <div className="flex items-baseline gap-2">
        <span aria-hidden className="size-3 shrink-0 translate-y-px rounded-sm border" style={{ background: item.sent ? COLORS[item.kind] : "transparent", borderColor: item.kind === "pin" ? "var(--ink)" : "var(--edge)" }} />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{item.label}</span>
        <span className="shrink-0 text-xs tabular-nums text-soft">about {item.tokens.toLocaleString("en-US")}</span>
      </div>
      <p className="mt-0.5 line-clamp-2 pl-5 text-sm wrap-anywhere">
        {item.kind === "pin" ? <mark className="box-decoration-clone bg-pin px-1 text-on-pin">{item.preview}</mark> : item.preview}
      </p>
      <p className="mt-0.5 pl-5 text-xs text-soft">{item.reason}</p>
      <div className="pl-3.5">
        {item.kind === "pin" && <button className="link" aria-label={`Unpin ${item.preview}`} onClick={() => run(ws.removePin(scope, item.id))}>Unpin</button>}
        {!item.required && !isBlocked && !wholeFile && (
          <>
            {item.choice ? <button className="link" aria-label={`Undo your choice for ${name}`} onClick={() => choose(null)}>Undo</button> : (
              <>
                {item.sent && <button className="link" aria-label={`Remove ${name}`} onClick={() => choose("removed")}>Remove</button>}
                {item.kind !== "summary" && <button className="link" aria-label={`Always include ${name}`} onClick={() => choose("forced")}>Always include</button>}
              </>
            )}
            {item.kind === "message" && item.choice !== "removed" && (
              <button className="link" aria-label={`Pin ${name}`} onClick={() => {
                const message = ws.get().messages[chat.id]?.find((m) => m.id === item.id);
                if (message) run(ws.addPin(chat.id, message.content, message.id));
              }}>Pin</button>
            )}
          </>
        )}
      </div>
    </li>
  );
}
