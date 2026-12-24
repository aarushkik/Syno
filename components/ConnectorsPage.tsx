"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import { CONNECTORS, type Connector } from "@/lib/connectors";
import { AppIcon } from "./AppIcon";
import { run, useWs, ws } from "./hooks";
import { Modal } from "./Modal";
import { Page } from "./Shell";

export function ConnectorsPage() {
  const connected = useWs((s) => s.settings.connectors);
  const [query, setQuery] = useState("");
  const [opening, setOpening] = useState<Connector | null>(null);
  const words = query.trim().toLowerCase();
  const found = CONNECTORS.filter((c) => `${c.name} ${c.about} ${c.category}`.toLowerCase().includes(words));
  const mine = found.filter((c) => connected[c.id]);
  const others = [...Map.groupBy(found.filter((c) => !connected[c.id]), (c) => c.category)];
  const row = (c: Connector) => (
    <li key={c.id} className="flex items-center gap-3 border-b border-line py-3">
      <AppIcon id={c.id} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">{c.name}{c.kind === "sample" && <span className="badge font-normal">Sample data</span>}</p>
        <p className="text-sm text-soft">{connected[c.id]?.repo || c.about}</p>
      </div>
      {connected[c.id]
        ? <><span className="hidden items-center gap-1 text-sm text-accent sm:flex"><Check size={16} aria-hidden />Connected</span><button type="button" className="btn" aria-label={`Disconnect ${c.name}`} onClick={() => run(ws.disconnect(c.id))}>Disconnect</button></>
        : <button type="button" className="btn" aria-label={`Connect ${c.name}`} onClick={() => setOpening(c)}>Connect</button>}
    </li>
  );
  return (
    <Page title="Connectors">
      <p className="mt-1 text-soft">Bring things from your other apps into a chat. You pick each item, and see exactly what is sent.</p>
      <p className="mt-3 rounded-md bg-accent-soft px-4 py-3 text-sm">GitHub works now, for public projects. The others show <strong>made-up sample items</strong> until their real sign-ins are added, so nothing of yours is read.</p>
      <input type="search" className="field mt-5" aria-label="Search connectors" placeholder="Search connectors" value={query} onChange={(e) => setQuery(e.target.value)} />
      {mine.length > 0 && <section aria-label="Connected" className="mt-6"><h2 className="section-title">Connected</h2><ul>{mine.map(row)}</ul></section>}
      {others.map(([category, list]) => <section key={category} aria-label={category} className="mt-6"><h2 className="section-title">{category}</h2><ul>{list.map(row)}</ul></section>)}
      {!found.length && <p className="mt-6 text-soft">No connector matches “{query.trim()}”. Try another word.</p>}
      {opening && <ConnectDialog connector={opening} onClose={() => setOpening(null)} />}
    </Page>
  );
}

function ConnectDialog({ connector: c, onClose }: { connector: Connector; onClose: () => void }) {
  const [problem, setProblem] = useState("");
  return (
    <Modal title={`Connect ${c.name}`} onClose={onClose}>
      <form noValidate onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        ws.connect(c.id, Object.fromEntries((c.fields ?? []).map((f) => [f.key, String(data.get(f.key) ?? "").trim()]))).then(onClose, (error: unknown) => setProblem(error instanceof Error ? error.message : "That didn't work."));
      }}>
        <p className="mt-3 text-sm font-medium">{c.kind === "sample" ? "The real connection will be able to see:" : "Syntavi will be able to see:"}</p>
        <ul className="mt-1 list-disc pl-5 text-sm">{c.reads.map((r) => <li key={r}>{r}</li>)}</ul>
        {c.kind === "sample" && <p className="mt-3 rounded-md bg-accent-soft px-3 py-2 text-sm">For now this uses made-up sample items. No sign-in is needed, and nothing leaves your device.</p>}
        {c.fields?.map((f, i) => (
          <label key={f.key} className="mt-4 block text-sm font-medium">{f.label}
            <input name={f.key} className="field mt-1 font-normal" placeholder={f.placeholder} autoComplete="off" autoCapitalize="none" spellCheck={false} autoFocus={i === 0} />
          </label>
        ))}
        <p role="alert" className="mt-2 text-sm text-bad empty:hidden">{problem}</p>
        <p className="mt-3 text-sm text-soft">It can only read. You can disconnect at any time.</p>
        <div className="mt-4 flex justify-end gap-2"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn-main">{c.kind === "sample" ? "Try with sample data" : "Connect"}</button></div>
      </form>
    </Modal>
  );
}
