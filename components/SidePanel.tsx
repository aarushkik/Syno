"use client";
import { useEffect, useRef } from "react";
import { useWide } from "./hooks";

/** A column on computers that can be hidden. On phones it slides in over the chat. */
export function SidePanel({ side, label, open, onClose, children }: { side: "left" | "right"; label: string; open: boolean; onClose: () => void; children: React.ReactNode }) {
  const wide = useWide();
  const ref = useRef<HTMLElement>(null);
  const covering = !wide && open;

  useEffect(() => {
    if (!covering) return;
    const before = document.activeElement as HTMLElement | null;
    const panel = ref.current!;
    panel.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open], [popover]:popover-open")) return;
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab") return;
      const items = [...panel.querySelectorAll<HTMLElement>("a[href],button:not(:disabled),input,select,textarea,summary")].filter((x) => x.checkVisibility());
      const edge = e.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge || !panel.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (before?.isConnected) before.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when it opens or closes
  }, [covering]);

  const place = side === "left" ? "left-0 w-[min(18rem,88vw)] lg:w-[17rem] bg-[var(--spine)]" : "right-0 w-[min(24rem,94vw)] lg:w-[22rem] border-l bg-side";
  // Hidden on a phone: moved off the screen. Hidden on a computer: pulled out of the row, so the chat gets the space.
  const away = side === "left" ? "invisible max-lg:-translate-x-full lg:-ml-[17rem]" : "invisible max-lg:translate-x-full lg:-mr-[22rem]";
  return (
    <>
      {covering && <div className="fixed inset-0 z-30 bg-black/50" onClick={onClose} aria-hidden />}
      <aside ref={ref} aria-label={label} inert={!open} {...(covering ? { role: "dialog", "aria-modal": true } : {})}
        className={`slide fixed inset-y-0 z-40 flex shrink-0 flex-col overflow-hidden border-line lg:static lg:z-auto ${place} ${open ? "" : away}`}>
        {children}
      </aside>
    </>
  );
}
