"use client";
import { memo, useDeferredValue, useEffect, useRef, useState } from "react";
import { errorHelp, otherModels } from "@/lib/app/errors";
import type { ModelInfo } from "@/lib/contract";
import type { Message, Pin } from "@/lib/storage/types";
import { CopyButton, Markdown } from "./Markdown";
import { usePinHighlight } from "./pin-highlight";

type Props = {
  message: Message; switched: boolean; pins: Pin[]; models: ModelInfo[] | null; busy: boolean;
  /** This is the latest answer, so it can be retried. */
  last: boolean;
  onRetry: (modelId?: string) => void; onPin: (text: string, messageId: string) => void; onBranch: (messageId: string) => void;
};

export const MessageItem = memo(function MessageItem({ message, switched, pins, models, busy, last, onRetry, onPin, onBranch }: Props) {
  const { content, error, role, status } = message;
  const body = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState("");
  const shown = useDeferredValue(content);
  const mine = pins.filter((p) => p.messageId === message.id).map((p) => p.text);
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

  const streaming = status === "streaming";
  const help = error && errorHelp(error);
  const others = last && error && help?.otherModel ? otherModels(models ?? [], message.modelId, error.code) : [];
  const user = role === "user";

  const text = (
    <div ref={body} className={user ? "whitespace-pre-wrap wrap-anywhere" : "prose wrap-anywhere"}>{user ? content : <Markdown text={shown} />}</div>
  );
  return (
    <>
      {switched && (
        <div role="separator" aria-label={`Switched to ${message.modelName}`} className="my-6 flex items-center gap-3 text-sm text-soft before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
          Switched to {message.modelName}
        </div>
      )}
      <article aria-label={user ? "You" : message.modelName} data-role={role} className={`mb-7 ${user ? "ml-auto w-fit max-w-[88%] rounded-lg bg-side px-4 py-3" : ""}`}>
        {user ? <h2 className="sr-only">You</h2> : (
          <h2 className="mb-1.5 text-sm font-bold text-accent">
            {message.modelName}
            {status === "incomplete" && <span className="ml-2 rounded border border-bad px-1.5 font-normal text-bad">Incomplete</span>}
          </h2>
        )}
        {message.superseded
          ? <details><summary className="text-sm text-soft">Earlier try. Not sent to the AI.</summary><div className="mt-2">{text}</div></details>
          : content ? text : streaming ? <p className="text-soft">Waiting for the answer…</p> : !error && <p className="text-soft">Stopped before any text arrived.</p>}

        {help && !message.superseded && (
          <div role="alert" className="mt-3 rounded-md border border-bad bg-bad-soft px-4 py-3">
            <p className="font-bold text-bad">{help.title}</p>
            <p className="mt-1">{help.next}</p>
            {last && (help.retry || others.length > 0) && (
              <>
                <div className="mt-3 flex flex-wrap gap-2">
                  {others.map((m) => <button key={m.id} className="btn" disabled={busy} onClick={() => onRetry(m.id)}>Continue with {m.name}</button>)}
                  {help.retry && <button className="btn" disabled={busy} onClick={() => onRetry()}>Try again</button>}
                </div>
                <p className="mt-2 text-sm text-soft">Each try uses one message.{others.length > 0 && " Another model means your chat goes to a different company."}</p>
              </>
            )}
          </div>
        )}
        {!streaming && !message.superseded && (content || (last && !error)) && (
          <div className={`mt-1 flex flex-wrap gap-x-1 ${user ? "-mb-1.5 justify-end" : "-ml-1.5"}`}>
            {content && (
              <>
                <CopyButton text={content} />
                <button className="link" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPin(selected || content, message.id); document.getSelection()?.removeAllRanges(); }}>
                  {selected ? "Pin selected text" : "Pin"}
                </button>
                <button className="link" onClick={() => onBranch(message.id)}>Branch from here</button>
              </>
            )}
            {last && !error && message.modelId && <button className="link" disabled={busy} title="Uses one message" onClick={() => onRetry()}>Retry (uses 1 message)</button>}
          </div>
        )}
      </article>
    </>
  );
});
