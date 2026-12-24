"use client";
import { Check, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { CONNECTORS, type ConnectorItem } from "@/lib/connectors";
import type { Scope } from "@/lib/storage/types";
import { go, useWs, ws } from "./hooks";
import { Modal } from "./Modal";

/** Picks items from connected apps and adds them to a chat or project as files. */
export function AppPicker({ scope, onClose }: { scope: Scope; onClose: () => void }) {
  const connected = useWs((s) => s.settings.connectors);
  const files = useWs((s) => s.files[scope]);
  const mine = CONNECTORS.filter((c) => connected[c.id]);
  const [id, setId] = useState(mine[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<ConnectorItem[] | null>(null);
  const [problem, setProblem] = useState("");
  const [adding, setAdding] = useState<string | null>(null);
  const app = mine.find((c) => c.id === id);

  useEffect(() => {
    if (!app) return;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      app.search(query, connected[app.id] ?? {}, stop.signal).then(
        (found) => { if (!stop.signal.aborted) { setItems(found); setProblem(""); } },
        (error: unknown) => { if (!stop.signal.aborted) { setItems([]); setProblem(error instanceof Error ? error.message : "That didn't work."); } },
      );
    }, query ? 250 : 0);
    return () => {
      stop.abort();
      clearTimeout(timer);
    };
  }, [app, query, connected]);

  if (!app) return (
    <Modal title="Add from your apps" onClose={onClose}>
      <p className="mt-2">No apps are connected yet.</p>
      <div className="mt-4 flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn-main" onClick={() => { onClose(); go("/connectors"); }}>Choose apps</button></div>
    </Modal>
  );
  const add = async (item: ConnectorItem) => {
    setAdding(item.id);
    setProblem("");
    try {
      await ws.attachItem(scope, app.id, item.id);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "That item couldn't be added.");
    }
    setAdding(null);
  };
  return (
    <Modal title="Add from your apps" onClose={onClose} wide>
      <div className="mt-3 flex flex-wrap gap-2">
        <select className="field w-auto py-1.5 text-sm" aria-label="App" value={id} onChange={(e) => { setId(e.target.value); setItems(null); setQuery(""); }}>{mine.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <input type="search" className="field min-w-0 flex-1 basis-40 py-1.5 text-sm" aria-label={`Search ${app.name}`} placeholder={`Search ${app.name}`} value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {app.kind === "sample" && <p className="mt-2 text-xs text-soft">Sample data. These items are made up.</p>}
      <p role="alert" className="mt-2 text-sm text-bad empty:hidden">{problem}</p>
      <ul className="mt-2 max-h-[46dvh] min-h-24 overflow-y-auto">
        {items?.map((item) => {
          const added = files?.some((f) => f.source?.connector === app.id && f.source.item === item.id);
          return (
            <li key={item.id} className="flex items-center gap-3 border-b border-line py-2">
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{item.title}</span><span className="block truncate text-xs text-soft">{item.detail}</span></span>
              <button type="button" className="btn shrink-0" aria-label={`${added ? "Added" : "Add"} ${item.title}`} disabled={added || adding !== null} onClick={() => void add(item)}>{added ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}{adding === item.id ? "Adding…" : added ? "Added" : "Add"}</button>
            </li>
          );
        })}
      </ul>
      <p role="status" className="text-sm text-soft">{items === null ? "Looking…" : !items.length && !problem ? "Nothing found. Try another word." : ""}</p>
      <div className="mt-3 flex justify-end"><button type="button" className="btn-main" onClick={onClose}>Done</button></div>
    </Modal>
  );
}
