"use client";
import type { LucideIcon } from "lucide-react";
import { Check } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type RefObject } from "react";

export function IconButton({ label, icon: Icon, size = 18, className = "", ...rest }: { label: string; icon: LucideIcon; size?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} className={`icon-btn ${className}`} {...rest}>
      <Icon size={size} aria-hidden />
    </button>
  );
}

/** Opens a pop-up next to its button. The browser handles Escape, clicks outside, and returning focus. */
export function usePopover(align: "start" | "end" = "start") {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const el = pop.current;
    if (!el) return;
    const onToggle = (e: Event) => setOpen((e as ToggleEvent).newState === "open");
    el.addEventListener("beforetoggle", onToggle);
    return () => el.removeEventListener("beforetoggle", onToggle);
  }, []);
  // Placed after its content is drawn, because the size decides whether it opens up or down.
  useLayoutEffect(() => {
    const el = pop.current;
    if (!open || !el) return;
    const place = () => {
      const t = trigger.current?.getBoundingClientRect();
      if (!t) return;
      const gap = 6, edge = 8;
      el.style.maxHeight = "none";
      const { offsetWidth: w, offsetHeight: h } = el;
      const below = innerHeight - t.bottom - gap - edge, above = t.top - gap - edge;
      const down = below >= h || below >= above;
      el.style.maxHeight = `${Math.max(120, Math.min(560, down ? below : above))}px`;
      el.style.left = `${Math.max(edge, Math.min(innerWidth - w - edge, align === "end" ? t.right - w : t.left))}px`;
      el.style.top = down ? `${t.bottom + gap}px` : "auto";
      el.style.bottom = down ? "auto" : `${innerHeight - t.top + gap}px`;
    };
    // The pop-up has no size until the browser has shown it.
    const frame = requestAnimationFrame(place);
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
    };
  }, [open, align]);
  return { id, trigger, pop, open, close: () => pop.current?.hidePopover() };
}

export type MenuItem = { label: string; icon?: LucideIcon; hint?: string; danger?: boolean; checked?: boolean; disabled?: boolean; onSelect: () => void } | null;

/** Moves focus with the arrow keys between the matching elements. */
export function arrowKeys(root: RefObject<HTMLElement | null>, selector: string) {
  return (e: React.KeyboardEvent) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const items = [...(root.current?.querySelectorAll<HTMLElement>(selector) ?? [])];
    if (!items.length) return;
    e.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : e.key === "ArrowDown" ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
    items[next]?.focus();
  };
}

/** A button with a menu. Items that are null draw a line. */
export function Menu({ label, icon, items, align = "end", children, className = "icon-btn", disabled }: { label: string; icon?: LucideIcon; items: MenuItem[]; align?: "start" | "end"; children?: ReactNode; className?: string; disabled?: boolean }) {
  const { id, trigger, pop, open, close } = usePopover(align);
  const Icon = icon;
  // Choices that become possible while the menu is open wait until next time. Otherwise the others would slide under the mouse mid-click.
  const [offered, setOffered] = useState<Set<string> | null>(null);
  if (open && !offered) setOffered(new Set(items.flatMap((item) => (item ? [item.label] : []))));
  if (!open && offered) setOffered(null);
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => pop.current?.querySelector<HTMLElement>("[role^=menuitem]:not(:disabled)")?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, pop]);
  return (
    <>
      <button ref={trigger} type="button" popoverTarget={id} aria-label={label} title={children ? undefined : label} aria-haspopup="menu" aria-expanded={open} className={className} disabled={disabled}>
        {Icon && <Icon size={18} aria-hidden />}
        {children}
      </button>
      <div ref={pop} id={id} popover="auto" role="menu" aria-label={label} className="pop w-max min-w-52 max-w-[calc(100vw-16px)] overflow-y-auto p-1.5" onKeyDown={arrowKeys(pop, "[role^=menuitem]:not(:disabled)")}>
        {open && items.filter((item) => !item || !offered || offered.has(item.label)).map((item, i) => item ? (
          <button key={i} type="button" role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"} aria-checked={item.checked} disabled={item.disabled} onClick={() => { close(); item.onSelect(); }}
            className={`flex min-h-9 w-full items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-left text-sm hover:bg-hover focus-visible:bg-hover focus-visible:outline-0 disabled:opacity-50 ${item.danger ? "text-bad" : ""}`}>
            {item.icon && <item.icon size={16} aria-hidden className={item.danger ? "" : "text-soft"} />}
            <span className="flex-1">{item.label}{item.hint && <span className="block text-xs text-soft">{item.hint}</span>}</span>
            {item.checked && <Check size={16} aria-hidden className="text-accent" />}
          </button>
        ) : <div key={i} role="separator" className="my-1.5 border-t border-line" />)}
      </div>
    </>
  );
}

/** A row of choices where one is always on. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div className="inline-flex max-w-full flex-wrap overflow-hidden rounded-md border border-edge bg-raised">
        {options.map(([option, text]) => (
          <label key={option} className="relative flex min-h-9 items-center px-4 text-sm font-medium text-soft not-first:border-l not-first:border-line hover:text-ink has-checked:bg-accent has-checked:font-semibold has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-[-4px] has-focus-visible:outline-edge">
            <input type="radio" name={name} className="absolute inset-0 opacity-0" checked={value === option} onChange={() => onChange(option)} />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A setting with its name and explanation on the left and its choices on the right. They stack when there is no room. */
export function SettingRow({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line py-3.5">
      <div className="min-w-0 flex-1 basis-64"><p className="font-medium">{label}</p>{help && <p className="text-sm text-soft">{help}</p>}</div>
      {children}
    </div>
  );
}

/** A setting with its name and explanation on the left and an on/off switch on the right. */
export function Toggle({ label, help, checked, onChange }: { label: string; help?: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-6 border-b border-line py-3.5">
      <span><span className="font-medium">{label}</span>{help && <span className="block text-sm text-soft">{help}</span>}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="relative h-6 w-11 shrink-0 appearance-none rounded-full border border-edge bg-side before:absolute before:left-0.5 before:top-0.5 before:size-[1.125rem] before:rounded-full before:bg-edge before:transition-transform checked:border-accent checked:bg-accent checked:before:translate-x-5 checked:before:bg-on-accent" />
    </label>
  );
}
