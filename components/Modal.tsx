"use client";
import { useEffect, useId, useRef, useState } from "react";

/** Shown after one Escape when there is writing to lose. */
export const ESCAPE_AGAIN = "Press Escape or Back again to close this and lose what you wrote.";

/** A real <dialog>, so the browser handles focus, Escape, and the page behind it. */
export function Modal({ title, onClose, wide, size, children }: { title: string; onClose: () => void; wide?: boolean; size?: "max"; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  /** Big boxes the person wrote in. Losing a name is no trouble, but losing a long answer is. */
  const written = useRef(new Set<HTMLTextAreaElement>());
  const [warned, setWarned] = useState(false);
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      // Go back to the button that opened this, so keyboard users keep their place.
      if (opener?.isConnected) opener.focus();
    };
  }, [opener]);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => {
        e.preventDefault();
        if (!warned && [...written.current].some((box) => box.isConnected && box.value.trim())) setWarned(true);
        else onClose();
      }}
      // Some browsers close it on a second Escape without asking.
      onClose={() => { if (!ref.current?.open) onClose(); }}
      onInput={(e) => { setWarned(false); if (e.target instanceof HTMLTextAreaElement) written.current.add(e.target); }}
      className={`m-auto max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg border border-t-4 border-line border-t-ink bg-raised p-4 shadow-float sm:p-6 ${size ? "w-[min(68rem,calc(100vw-1.5rem))]" : wide ? "w-[min(44rem,calc(100vw-1.5rem))]" : "w-[min(30rem,calc(100vw-2rem))]"} text-ink backdrop:bg-[rgb(10_14_28/0.55)]`}>
      <h2 id={id} className="font-serif text-xl font-semibold">{title}</h2>
      {warned && <p role="alert" className="sticky top-0 z-10 mt-2 rounded-md border border-bad bg-bad-soft px-3 py-2 text-sm font-medium text-bad">{ESCAPE_AGAIN}</p>}
      {children}
    </dialog>
  );
}

export function Confirm({ title, text, action, onConfirm, onClose }: { title: string; text: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <p className="mt-2">{text}</p>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button className="btn" onClick={onClose} autoFocus>Cancel</button>
        <button className="btn-bad" onClick={() => { onClose(); onConfirm(); }}>{action}</button>
      </div>
    </Modal>
  );
}

export function AskName({ title, label, initial = "", action, onSave, onClose }: { title: string; label: string; initial?: string; action: string; onSave: (name: string) => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose}>
      <form className="mt-4" onSubmit={(e) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get("name")).trim();
        if (!name) return;
        onClose();
        onSave(name);
      }}>
        <label className="block font-semibold">{label}
          <input name="name" className="field mt-1 font-normal" defaultValue={initial} maxLength={100} required autoFocus autoComplete="off" />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn-main">{action}</button>
        </div>
      </form>
    </Modal>
  );
}
