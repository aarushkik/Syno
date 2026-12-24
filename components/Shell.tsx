"use client";
import { PanelLeft, Search } from "lucide-react";
import { createContext, use, type ReactNode } from "react";
import { useWs } from "./hooks";
import { IconButton } from "./ui";

export const Shell = createContext({ menuOpen: true, toggleMenu: () => {}, panelOpen: true, togglePanel: () => {}, find: () => {}, bringIn: () => {} });

/** The bar at the top of every screen. */
export function Header({ children }: { children?: ReactNode }) {
  const { menuOpen, toggleMenu, find } = use(Shell);
  return (
    <header className="flex min-h-14 items-center gap-1 border-b border-line px-2 sm:px-3">
      <IconButton label={menuOpen ? "Hide side list" : "Show side list"} icon={PanelLeft} onClick={toggleMenu} />
      <IconButton label="Go to anything (Command or Control K)" icon={Search} className="max-sm:hidden" onClick={find} />
      {children}
    </header>
  );
}

export function MessagesLeft() {
  const status = useWs((s) => s.status);
  const noAi = useWs((s) => s.models?.length === 0);
  const { messagesLeft: left = null, dailyLimit: limit = null } = status ?? {};
  const wide = "max-sm:hidden";
  return (
    <span className="shrink-0 px-1 text-xs text-soft" data-testid="messages-left">
      {noAi ? "No AI connected" : left === null ? <><span className={wide}>Messages left today: </span>unknown</>
        : <>{left}<span className={wide}>{limit !== null && ` of ${limit}`} messages</span> left<span className={wide}> today</span></>}
    </span>
  );
}

/** A normal page with a readable width. */
export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
      <Header><span className="flex-1" />{actions}<MessagesLeft /></Header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-8">
          <h1 className="text-2xl font-bold wrap-anywhere">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}
