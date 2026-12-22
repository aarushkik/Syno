"use client";
import { useEffect, useState } from "react";
import type { UsageRecord } from "@/lib/storage/types";
import { about, ws } from "./hooks";

export function UsagePage() {
  const [records, setRecords] = useState<UsageRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { ws.loadUsage().then(setRecords, () => setFailed(true)); }, []);

  const sum = (list: UsageRecord[]) => {
    const sent = list.reduce((n, r) => n + r.sentTokens, 0);
    return { count: list.length, sent, saved: list.reduce((n, r) => n + r.fullTokens, 0) - sent };
  };
  const all = sum(records ?? []);
  const models = Map.groupBy(records ?? [], (r) => r.modelName);
  const share = all.sent + all.saved ? (all.sent / (all.sent + all.saved)) * 100 : 0;
  return (
    <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto px-4 py-8 outline-none sm:px-10">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold">Usage</h1>
        {failed ? <p className="mt-4 text-bad">Usage couldn't be loaded. Reload the page to try again.</p>
          : !records ? <p className="mt-4 text-soft">Loading…</p>
          : !records.length ? <p className="mt-4 text-soft">Nothing sent yet. Send a message and it will be counted here.</p> : (
          <>
            <p className="mt-4 text-xl"><strong>{all.count}</strong> message{all.count === 1 ? "" : "s"} sent, including retries</p>
            <div className="mt-6 flex h-12 overflow-hidden rounded-md border-2 border-ink" role="img" aria-label={`${about(share)}% of the text was sent.`}>
              <span className="bg-accent" style={{ width: `${share}%` }} />
            </div>
            <dl className="mt-3 flex flex-wrap justify-between gap-4">
              <div><dt className="text-soft">Tokens sent</dt><dd className="text-2xl font-bold">{about(all.sent)}</dd></div>
              <div className="sm:text-right"><dt className="text-soft">Left out, compared with sending everything</dt><dd className="text-2xl font-bold">{about(all.saved)}</dd></div>
            </dl>
            <div className="mt-8 overflow-x-auto">
              <table className="w-full text-left tabular-nums">
                <thead><tr className="border-b-2 border-ink"><th className="py-2 pr-3">Model</th><th className="pr-3">Messages</th><th className="pr-3">Sent</th><th>Left out</th></tr></thead>
                <tbody>{[...models].map(([name, list]) => { const s = sum(list); return (
                  <tr key={name} className="border-b border-line"><td className="py-2 pr-3">{name}</td><td className="pr-3">{s.count}</td><td className="pr-3">{about(s.sent)}</td><td>{about(s.saved)}</td></tr>
                ); })}</tbody>
              </table>
            </div>
            <p className="mt-4 text-soft">The message count is exact. All token numbers are estimates: the number of characters divided by 4. Counts are for this browser only.</p>
          </>
        )}
      </div>
    </main>
  );
}
