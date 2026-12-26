"use client";
import { Bookmark, ChevronLeft, ChevronRight, Columns2, Ellipsis, FileText, GitBranch, Info, Pencil, Pin as PinIcon, RefreshCw, Volume2 } from "lucide-react";
import { memo, useDeferredValue, useEffect, useRef, useState, type CSSProperties } from "react";
import { errorHelp, otherModels } from "@/lib/app/errors";
import { handoverText } from "@/lib/app/handover";
import { forReading } from "@/lib/app/reading";
import type { ModelInfo } from "@/lib/contract";
import { formatCost } from "@/lib/models/cost";
import { estimateTokens } from "@/lib/packer/tokens";
import type { Message, Pin } from "@/lib/storage/types";
import { about } from "./hooks";
import { CopyButton, Markdown } from "./Markdown";
import { CompareDialog } from "./CompareDialog";
import { PromptDialog } from "./PromptSettings";
import { useReadAloud } from "./read-aloud";
import { PartsView } from "./PartsView";
import { usePinHighlight } from "./pin-highlight";
import { ESCAPE_AGAIN } from "./Modal";
import { IconButton, Menu } from "./ui";

type Props = {
  message: Message;
  /** This message and its other versions, oldest first. */
  versions: Message[] | undefined;
  /** The color of the line beside this message, and of the line above it. */
  thread: string; threadBefore: string;
  /** Names of the files added with this message. */
  files: string;
  switched: boolean; pins: Pin[]; models: ModelInfo[] | null; busy: boolean;
  /** This is the latest answer. */
  last: boolean;
  onRetry: (modelId?: string) => void; onRegenerate: (answerId: string, modelId?: string) => void; onEdit: (messageId: string, text: string) => void;
  onPin: (text: string, messageId: string) => void; onBranch: (messageId: string) => void; onVersion: (messageId: string) => void;
  onRetryPart: (messageId: string, part: number, modelId?: string) => void;
};

const number = (n: number) => n.toLocaleString("en-US");

export const MessageItem = memo(function MessageItem(p: Props) {
  const { message, versions = [], files, switched, thread, threadBefore, pins, models, busy, last } = p;
  const { content, error, role, status } = message;
  const body = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  const [warned, setWarned] = useState(false);
  const [details, setDetails] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const shown = useDeferredValue(content);
  const mine = pins.filter((pin) => pin.messageId === message.id).map((pin) => pin.text);
  usePinHighlight(body, shown, mine);

  useEffect(() => {
    const onSelect = () => {
      const selection = document.getSelection();
      const inside = !!selection && !selection.isCollapsed && !!body.current?.contains(selection.anchorNode) && body.current.contains(selection.focusNode);
      setSelected(inside ? selection.toString().trim() : "");
    };
    document.addEventListener("selectionchange", onSelect);
    return () => document.removeEventListener("selectionchange", onSelect);
  }, []);

  const user = role === "user";
  const streaming = status === "streaming";
  const reader = useReadAloud(content);
  const pin = () => { p.onPin(selected || content, message.id); document.getSelection()?.removeAllRanges(); };
  const help = error && errorHelp(error);
  const others = last && error && help?.otherModel ? otherModels(models ?? [], message.modelId, error.code) : [];
  const at = versions.findIndex((v) => v.id === message.id);
  // Only new messages slide in. Opening an old chat stays still.
  const [fresh] = useState(() => Date.now() - message.createdAt < 2_000);

  const pager = versions.length > 1 && (
    <span className="flex items-center text-xs text-soft" role="group" aria-label="Versions">
      <IconButton label="Previous version" icon={ChevronLeft} size={16} className="w-7" disabled={at <= 0 || busy} onClick={() => p.onVersion(versions[at - 1]!.id)} />
      <span className="tabular-nums">{at + 1}/{versions.length}</span>
      <IconButton label="Next version" icon={ChevronRight} size={16} className="w-7" disabled={at >= versions.length - 1 || busy} onClick={() => p.onVersion(versions[at + 1]!.id)} />
      {!user && versions.filter((v) => v.content).length > 1 && <IconButton label="Compare answers" icon={Columns2} size={16} disabled={busy} onClick={() => setComparing(true)} />}
    </span>
  );

  const line = { "--thread": thread, "--node": thread } as CSSProperties;
  const { handover } = message;
  if (editing)
    return (
      <div className="thread pb-7" style={line}><form className="rounded-lg border border-accent bg-raised p-3" onSubmit={(e) => {
        e.preventDefault();
        const text = String(new FormData(e.currentTarget).get("text")).replace(/\r\n/g, "\n");
        if (!text.trim()) return;
        setEditing(false);
        p.onEdit(message.id, text);
      }}>
        <textarea name="text" aria-label="Edit your message" className="field max-h-[50dvh] min-h-20 resize-none [field-sizing:content]" defaultValue={content} autoFocus onChange={() => setWarned(false)} onKeyDown={(e) => {
          if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
          if (!warned && e.currentTarget.value !== content) setWarned(true);
          else setEditing(false);
        }} />
        {warned && <p role="alert" className="mt-2 text-sm font-medium text-bad">{ESCAPE_AGAIN}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="flex-1 text-xs text-soft">Uses 1 message. The old version stays, and you can switch back to it.</p>
          <button type="button" className="btn" onClick={() => setEditing(false)}>Cancel</button>
          <button className="btn-main" disabled={busy}>Send new version</button>
        </div>
      </form></div>
    );

  return (
    <>
      {(switched || handover?.because) && (
        <div role="separator" aria-label={`Switched to ${message.modelName}.${handover ? ` ${handoverText(handover, message.modelName!)}` : ""}`} className="thread pb-6" style={{ "--thread": message.parts ? "var(--line)" : `linear-gradient(${threadBefore} 20%, ${thread} 80%)` } as CSSProperties}>
          <span aria-hidden className="thread-knot" />
          <div className="border-y border-line py-3.5">
            <p className="font-serif text-xl font-semibold italic">{message.parts ? "Shared between several AIs" : `${message.modelName} took over`}</p>
            {handover && <p className="text-sm text-soft">{handoverText(handover, message.modelName!)}</p>}
          </div>
        </div>
      )}
      <div className={`thread ${user ? "pb-10" : "pb-7"}`} style={line}>
      <article aria-label={user ? "You" : message.modelName} data-role={role} data-message={message.id} tabIndex={-1} className={`scroll-mt-6 rounded-md outline-none ${fresh ? "appear" : ""}`}>
        {user ? <h2 className="who mine font-medium italic text-soft"><span aria-hidden className="thread-node mine" />You</h2> : (
          <h2 className="who" style={{ color: message.parts ? undefined : thread }}>
            {!message.parts && <span aria-hidden className="thread-node" />}
            {message.parts ? `${new Set(message.parts.map((part) => part.modelName)).size} AIs` : message.modelName}
            {!message.parts && message.modelId?.startsWith("demo/") && <span className="badge font-normal">Sample</span>}
            {status === "incomplete" && <span className="badge border-bad font-normal text-bad">Incomplete</span>}
          </h2>
        )}
        {files && <p className="mb-1.5 flex max-w-full items-center gap-1.5 text-sm text-soft"><FileText size={15} aria-hidden className="shrink-0" /><span className="sr-only">With </span><span className="truncate">{files}</span></p>}
        {message.parts ? <div ref={body} className="wrap-anywhere"><PartsView message={message} models={models} busy={busy} last={last} onRetry={(part, modelId) => p.onRetryPart(message.id, part, modelId)} /></div>
          : content ? <div ref={body} className={user ? `question whitespace-pre-wrap wrap-anywhere ${content.length > 280 ? "long" : ""}` : "prose wrap-anywhere"}>{user ? content : <Markdown text={forReading(shown, streaming)} />}</div>
          : streaming ? <p className="waiting flex items-center gap-1 py-2 text-soft" aria-label="Waiting for the answer"><span className="size-2 rounded-full bg-accent" /><span className="size-2 rounded-full bg-accent" /><span className="size-2 rounded-full bg-accent" /></p>
          : !error && <p className="text-soft">Stopped before any text arrived.</p>}

        {help && (
          <div role="alert" className="mt-3 rounded-md border border-bad bg-bad-soft px-4 py-3">
            <p className="font-bold text-bad">{help.title}</p>
            <p className="mt-1">{help.next}</p>
            {last && (help.retry || others.length > 0) && (
              <>
                <div className="mt-3 flex flex-wrap gap-2">
                  {others.map((m) => <button key={m.id} className="btn" disabled={busy} onClick={() => p.onRetry(m.id)}>Continue with {m.name}</button>)}
                  {help.retry && <button className="btn" disabled={busy} onClick={() => p.onRetry()}>Try again</button>}
                </div>
                <p className="mt-2 text-sm">Each try uses one message.{others.length > 0 && " Another model means your chat goes to a different company."}</p>
              </>
            )}
          </div>
        )}
        {!streaming && (
          <div className={`-ml-2 flex flex-wrap items-center ${user ? "absolute" : "mt-1"} ${last || selected || versions.length > 1 ? "" : "quiet"}`}>
            {pager}
            {content && <CopyButton text={content} />}
            {user && <IconButton label="Edit" icon={Pencil} size={16} disabled={busy} onClick={() => { setWarned(false); setEditing(true); }} />}
            {!user && message.modelId && !error && (
              <Menu label="Regenerate" icon={RefreshCw} align="start" disabled={busy || !models?.length} items={[
                { label: "Answer again", icon: RefreshCw, hint: message.parts ? "As one answer. Uses 1 message." : "Uses 1 message. Keeps this answer too.", onSelect: () => p.onRegenerate(message.id) },
                null,
                ...(models ?? []).filter((m) => m.id !== message.modelId).slice(0, 12).map((m) => ({ label: `Answer with ${m.name}`, hint: m.provider, onSelect: () => p.onRegenerate(message.id, m.id) })),
              ]} />
            )}
            {selected && <button type="button" className="icon-btn w-auto gap-1.5 px-2 text-xs" onMouseDown={(e) => e.preventDefault()} onClick={pin}><PinIcon size={16} aria-hidden />Pin selected text</button>}
            {content && (
              <Menu label="More actions" icon={Ellipsis} align="start" items={[
                { label: "Pin", icon: PinIcon, hint: "Every model will remember it", onSelect: pin },
                ...(!user && reader.can ? [{ label: reader.reading ? "Stop reading" : "Read aloud", icon: Volume2, onSelect: reader.toggle }] : []),
                ...(user ? [{ label: "Save as prompt", icon: Bookmark, onSelect: () => setSaving(true) }] : []),
                { label: "Branch from here", icon: GitBranch, hint: "Copy the chat up to here", onSelect: () => p.onBranch(message.id) },
                { label: details ? "Hide details" : "Details", icon: Info, hint: "Model, tokens, and cost", onSelect: () => setDetails(!details) },
              ]} />
            )}
          </div>
        )}
        {details && <Details message={message} />}
        {saving && <PromptDialog prompt={{ name: content.split("\n")[0]!.slice(0, 40), text: content }} onClose={() => setSaving(false)} />}
        {comparing && <CompareDialog versions={versions} onUse={p.onVersion} onClose={() => setComparing(false)} />}
      </article>
      </div>
    </>
  );
});

function Details({ message }: { message: Message }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would mistake for a clean-up function.
    void box.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const { usage, sources } = message;
  const rows: [string, string][] = [["This text", `${about(estimateTokens(message.content))} tokens`]];
  if (usage) {
    rows.push(
      ["Sent to the model", usage.reportedInput !== undefined ? `${number(usage.reportedInput)} tokens, reported by the company` : `${about(usage.sentTokens)} tokens`],
      ["Left out to save tokens", `${about(usage.fullTokens - usage.sentTokens)} tokens`],
      ["Same start as last time", `${about(usage.repeatedTokens)} tokens. Some companies charge less for these.`],
      ["Answer", usage.reportedOutput !== undefined ? `${number(usage.reportedOutput)} tokens, reported by the company` : `${about(estimateTokens(message.content))} tokens`],
      ["Cost", formatCost(usage.cost)], ["Time", `${usage.seconds.toFixed(1)} seconds`],
    );
  }
  if (message.parts) rows.push(["Models used", [...new Set(message.parts.map((part) => part.modelName))].join(", ")], ["Cost", formatCost(message.parts.some((part) => part.usage && part.usage.cost === null) ? null : message.parts.reduce((sum, part) => sum + (part.usage?.cost ?? 0), 0))]);
  if (message.skill) rows.push(["Skill used", message.skill]);
  if (message.autoReason) rows.push(["Why this model", message.autoReason]);
  return (
    <div ref={box} className="arrive mt-1 w-full scroll-mb-32 rounded-md border border-line bg-raised p-3 text-left text-sm">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">{rows.map(([name, value]) => <div key={name} className="contents"><dt className="text-soft">{name}</dt><dd>{value}</dd></div>)}</dl>
      {!!sources?.length && (
        <div className="mt-2 border-t border-line pt-2">
          <p className="text-soft">File parts the model was given</p>
          <ul>{sources.map((s) => <li key={s.fileId} className="flex gap-2 wrap-anywhere"><FileText size={16} aria-hidden className="mt-0.5 shrink-0 text-soft" />{s.name}, version {s.version}, lines {s.lines}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
