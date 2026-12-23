"use client";
import { useEffect, useRef, useState } from "react";
import { ChatScreen } from "./ChatScreen";
import { go, run, useHash, useWide, useWs, ws } from "./hooks";
import { ProjectPage } from "./ProjectPage";
import { SettingsPage } from "./SettingsPage";
import { Sidebar } from "./Sidebar";
import { SidePanel } from "./SidePanel";
import { TopBar } from "./TopBar";
import { UsagePage } from "./UsagePage";
import { Welcome } from "./Welcome";

let started = false;

export function App({ devMenu }: { devMenu: boolean }) {
  const ready = useWs((s) => s.ready);
  const theme = useWs((s) => s.settings.theme);
  const problem = useWs((s) => s.storageProblem);
  const [menu, setMenu] = useState(false);
  const [sending, setSending] = useState(false);
  const wide = useWide();
  const hash = useHash();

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
    setSending(false);
  }, [hash]);

  return (
    <div className="flex h-dvh flex-col">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")?.focus(); }}
        className="btn-main absolute left-2 top-2 z-50 -translate-y-20 focus:translate-y-0">Skip to the chat</a>
      <TopBar devMenu={devMenu} onMenu={() => setMenu(true)} />
      {problem && <p role="alert" className="border-b border-bad bg-bad-soft px-4 py-2 text-bad">{problem}</p>}
      {!ready ? <p className="p-6 text-soft" role="status">Opening your chats…</p> : (
        <div className="flex min-h-0 flex-1">
          <SidePanel side="left" label="Projects and chats" open={menu} onClose={() => setMenu(false)}><Sidebar hash={hash} /></SidePanel>
          <Screen hash={hash} panelOpen={sending || wide} setPanel={setSending} />
        </div>
      )}
    </div>
  );
}

function Screen({ hash, panelOpen, setPanel }: { hash: string; panelOpen: boolean; setPanel: (open: boolean) => void }) {
  const [, page, id] = hash.split("/");
  const chatExists = useWs((s) => page === "chat" && s.chats.some((c) => c.id === id));
  const projectExists = useWs((s) => page === "project" && s.projects.some((p) => p.id === id));
  if (page === "usage") return <UsagePage />;
  if (page === "settings") return <SettingsPage />;
  if (projectExists) return <ProjectPage key={id} id={id!} />;
  if (chatExists) return <ChatScreen key={id} id={id!} panelOpen={panelOpen} setPanel={setPanel} />;
  return <Home />;
}

function Home() {
  // Starting from the side list counts too, so the welcome doesn't come back.
  const welcomed = useWs((s) => s.settings.welcomed || s.chats.length > 0 || s.projects.length > 0);
  const latest = useWs((s) => s.chats.reduce<(typeof s.chats)[number] | null>((a, b) => (!a || b.updatedAt > a.updatedAt ? b : a), null));
  const fresh = useRef(!window.location.hash);
  // Opening the site goes back to where you were.
  useEffect(() => {
    if (fresh.current && welcomed && latest) go(`/chat/${latest.id}`);
    fresh.current = false;
  }, [welcomed, latest]);
  if (!welcomed) return <Welcome />;
  return (
    <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto p-6 outline-none sm:p-12">
      <h1 className="text-3xl font-bold">What are you working on?</h1>
      <p className="mt-2 text-soft">Start a chat, or open one from the list.</p>
      <button className="btn-main mt-6" onClick={() => run(ws.createChat(null).then((c) => go(`/chat/${c.id}`)))}>New chat</button>
    </main>
  );
}
