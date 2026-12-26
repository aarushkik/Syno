"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChatScreen } from "./ChatScreen";
import { Home } from "./Home";
import { go, run, useHash, useWide, useWs, ws } from "./hooks";
import { BringIn } from "./BringIn";
// Listens from the start, because the browser offers this only once.
import "./install";
import { ConnectorsPage } from "./ConnectorsPage";
import { StylePage } from "./StylePage";
import { Palette } from "./Palette";
import { Snow } from "./Snow";
import { ProjectPage } from "./ProjectPage";
import { readSharedText } from "@/lib/import";
import { SettingsPage } from "./SettingsPage";
import { Shell } from "./Shell";
import { Sidebar } from "./Sidebar";
import { SidePanel } from "./SidePanel";
import { UsagePage } from "./UsagePage";

let started = false;

export function App({ devMenu }: { devMenu: boolean }) {
  const ready = useWs((s) => s.ready);
  const settings = useWs((s) => s.settings);
  const problem = useWs((s) => s.storageProblem);
  // On phones the side columns cover the chat, so they start closed. On computers the choice is remembered.
  const [menu, setMenu] = useState(false);
  const [panel, setPanel] = useState(false);
  const [finding, setFinding] = useState(false);
  const [bringing, setBringing] = useState(false);
  const wide = useWide();
  const hash = useHash();
  const { theme, sidebarOpen, panelOpen } = settings;

  useEffect(() => {
    if (started) return;
    started = true;
    void ws.start();
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (theme === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("syntavi-theme", theme);
    } catch {
      // Only means a short flash of the other theme on load.
    }
  }, [ready, theme]);
  useEffect(() => {
    setMenu(false);
    setPanel(false);
  }, [hash]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      if (!document.querySelector("dialog[open]")) setFinding(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Text from the browser button waits in a new chat. It is never sent by itself.
  useEffect(() => {
    const text = ready ? readSharedText(hash) : null;
    if (!text) return;
    history.replaceState(null, "", "#/");
    run((async () => {
      const chat = await ws.createChat(null);
      await ws.setDraft(chat.id, text);
      go(`/chat/${chat.id}`);
    })());
  }, [ready, hash]);

  const shell = useMemo(() => ({
    menuOpen: wide ? sidebarOpen : menu,
    toggleMenu: () => (wide ? run(ws.updateSettings({ sidebarOpen: !sidebarOpen })) : setMenu((open) => !open)),
    panelOpen: wide ? panelOpen : panel,
    find: () => setFinding(true),
    bringIn: () => setBringing(true),
    togglePanel: () => (wide ? run(ws.updateSettings({ panelOpen: !panelOpen })) : setPanel((open) => !open)),
  }), [wide, sidebarOpen, menu, panelOpen, panel]);

  return (
    <div className="isolate flex h-dvh flex-col overflow-hidden">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}
        className="btn-main absolute left-2 top-2 z-50 -translate-y-20 focus:translate-y-0">Skip to the chat</a>
      {problem && <p role="alert" className="border-b border-bad bg-bad-soft px-4 py-2 text-sm text-bad">{problem}</p>}
      {!ready ? <p className="m-auto text-soft" role="status">Opening your chats…</p> : (
        <Shell value={shell}>
          <div className="flex min-h-0 flex-1">
            <SidePanel side="left" label="Projects and chats" open={shell.menuOpen} onClose={() => setMenu(false)}><Sidebar hash={hash} devMenu={devMenu} /></SidePanel>
            <Screen hash={hash} closePanel={() => setPanel(false)} />
          </div>
          {bringing && <BringIn onClose={() => setBringing(false)} />}
          {finding && <Palette onClose={() => setFinding(false)} onBringIn={() => setBringing(true)} />}
          <Snow />
        </Shell>
      )}
    </div>
  );
}

function Screen({ hash, closePanel }: { hash: string; closePanel: () => void }) {
  const [, page, id] = hash.split("?")[0]!.split("/");
  const chatExists = useWs((s) => page === "chat" && s.chats.some((c) => c.id === id));
  const projectExists = useWs((s) => page === "project" && s.projects.some((p) => p.id === id));
  if (page === "usage") return <UsagePage />;
  if (page === "settings") return <SettingsPage section={id} />;
  if (page === "connectors") return <ConnectorsPage />;
  if (page === "style") return <StylePage />;
  if (projectExists) return <ProjectPage key={id} id={id!} />;
  if (chatExists) return <ChatScreen key={id} id={id!} closePanel={closePanel} />;
  return <Start />;
}

function Start() {
  // Starting from the side list counts too, so the welcome doesn't come back.
  const known = useWs((s) => s.settings.welcomed || s.chats.length > 0 || s.projects.length > 0);
  // Decided once, so the home page doesn't flash while the first chat is being made.
  const [welcomed] = useState(known);
  const latest = useWs((s) => s.chats.reduce<(typeof s.chats)[number] | null>((a, b) => (b.archived || (a && a.updatedAt >= b.updatedAt) ? a : b), null));
  const fresh = useRef(!window.location.hash);
  // Opening the site goes back to where you were.
  useEffect(() => {
    if (fresh.current && welcomed && latest) go(`/chat/${latest.id}`);
    fresh.current = false;
  }, [welcomed, latest]);
  return <Home firstTime={!welcomed} />;
}
