"use client";
import { PenLine } from "lucide-react";
import { wantsStyle } from "@/lib/style";
import { useWs } from "./hooks";

/** Shows whether the next message asks for the person's own writing style, and switches it for this chat. */
export function StyleToggle({ text, value, onPick }: { text: string; value: string; onPick: (choice: "on" | "off") => void }) {
  const style = useWs((s) => s.settings.style);
  if (!style) return null;
  const on = wantsStyle(text, value);
  return (
    <button type="button" aria-pressed={on} aria-label="Write like me" title={on ? "Uses your writing style" : "Use your writing style"} onClick={() => onPick(on ? "off" : "on")}
      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-sm px-2 text-sm hover:bg-hover ${on ? "bg-accent-soft font-medium text-accent" : "text-soft"}`}>
      <PenLine size={16} aria-hidden />{on && <span className="max-sm:hidden">My style</span>}
    </button>
  );
}
