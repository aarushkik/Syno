"use client";
import { PanelLeft } from "lucide-react";
import { createContext, use, type ReactNode } from "react";
import { useWs } from "./hooks";
import { IconButton } from "./ui";

export const Shell = createContext({ menuOpen: true, toggleMenu: () => {}, panelOpen: true, togglePanel: () => {}, find: () => {}, bringIn: () => {} });

/** The bar at the top of every screen. */
export function Header({ children }: { children?: ReactNode }) {
  const { menuOpen, toggleMenu } = use(Shell);
  return (
    <header className="flex min-h-14 items-center gap-1 px-2 sm:px-3">
      <IconButton label={menuOpen ? "Hide side list" : "Show side list"} icon={PanelLeft} onClick={toggleMenu} />
      {children}
    </header>
  );
}

export function MessagesLeft() {
  const status = useWs((s) => s.status);
  const noAi = useWs((s) => s.models?.length === 0);
  const { messagesLeft: left = null, dailyLimit: limit = null } = status ?? {};
  return (
    <p className="px-2.5 text-xs text-soft" data-testid="messages-left">
      {noAi ? "No AI connected" : left === null ? "Messages left today: unknown" : `${left}${limit === null ? "" : ` of ${limit}`} messages left today`}
    </p>
  );
}

/** A normal page with a readable width. */
export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <main id="main" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
      <Header><span className="flex-1" />{actions}</Header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-8">
          <h1 className="text-2xl font-bold wrap-anywhere">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}
