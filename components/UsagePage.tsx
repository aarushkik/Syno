"use client";
import { useEffect, useState } from "react";
import { dayStart, formatCost, monthStart, summarizeUsage } from "@/lib/models/cost";
import { isDemo } from "@/lib/models/details";
import type { UsageRecord } from "@/lib/storage/types";
import { about, useWs, ws } from "./hooks";
import { Page } from "./Shell";
import { Segmented } from "./ui";

const DAYS = 14;
type By = "model" | "project" | "chat";

export function UsagePage() {
  const [records, setRecords] = useState<UsageRecord[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [by, setBy] = useState<By>("model");
  const running = useWs((s) => s.running);
  const preview = useWs((s) => s.models?.some(isDemo) ?? false);
  const chats = useWs((s) => s.chats);
  const projects = useWs((s) => s.projects);
  // Read again whenever an answer starts or ends.
  useEffect(() => { ws.loadUsage().then(setRecords, () => setFailed(true)); }, [running]);

  if (failed) return <Page title="Usage"><p className="mt-4 text-bad">Usage couldn&apos;t be loaded. Reload the page to try again.</p></Page>;
  if (!records) return <Page title="Usage"><p className="mt-4 text-soft">Loading…</p></Page>;
  if (!records.length) return <Page title="Usage"><p className="mt-4 text-soft">Nothing sent yet. Send a message and it will be counted here.</p><Limit spent={0} unknown={0} /></Page>;

  const now = Date.now();
  const month = summarizeUsage(records, monthStart(now));
  const today = summarizeUsage(records, dayStart(now));
  const total = month.sent + month.leftOut;
  const saved = total ? (month.leftOut / total) * 100 : 0;
  const nameOf = (r: UsageRecord) => by === "model" ? `${r.modelName}, ${r.provider}`
    : by === "project" ? (r.projectId ? projects.find((p) => p.id === r.projectId)?.name ?? "Deleted project" : "No project")
    : chats.find((c) => c.id === r.chatId)?.title ?? "Deleted chat";
  const thisMonth = records.filter((r) => r.at >= monthStart(now));
  const groups = [...Map.groupBy(thisMonth, nameOf)].map(([name, list]) => ({ name, ...summarizeUsage(list) })).sort((a, b) => b.requests - a.requests);
  const cost = (s: typeof month) => (s.unknownCosts ? (s.cost ? `${formatCost(s.cost)} + unknown` : "unknown") : formatCost(s.cost));

  return (
    <Page title="Usage">
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
        {[["Messages today", `${today.requests}`], ["Messages this month", `${month.requests}`], ["Cost this month", cost(month)], ["Failed this month", `${month.failed}`]].map(([name, value]) => (
          <div key={name}><dt className="text-sm text-soft">{name}</dt><dd className="font-serif text-2xl font-semibold">{value}</dd></div>
        ))}
      </dl>

      <Limit spent={month.cost} unknown={month.unknownCosts} />

      <section aria-label="Token saving" className="mt-10">
        <h2 className="section-title">Tokens saved this month</h2>
        {month.leftOut > 0 ? (
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-side" role="img" aria-label={`${about(saved)}% was left out.`}>
            <span className="block h-full rounded-full bg-accent" style={{ width: `${saved}%` }} />
          </div>
        ) : <p className="text-sm text-soft">Nothing left out yet. This grows with long chats and files.</p>}
        <dl className="mt-2 flex flex-wrap justify-between gap-4 text-sm">
          <div><dt className="text-soft">Left out, compared with sending everything</dt><dd className="text-lg font-bold">{about(month.leftOut)}</dd></div>
          <div className="sm:text-right"><dt className="text-soft">Sent to models</dt><dd className="text-lg font-bold">{about(month.sent)}</dd></div>
        </dl>
        <p className="mt-3 text-sm">
          {month.repeated > 0 && `About ${month.repeated.toLocaleString("en-US")} of the tokens sent were the same start as the message before. Many companies store that part and charge less for it. `}{preview ? "" : month.reported ? `Companies reported ${month.reportedInput.toLocaleString("en-US")} tokens in and ${month.reportedOutput.toLocaleString("en-US")} out, for ${month.reported} of ${month.requests} messages.` : "No company has reported its own numbers yet."}
        </p>
      </section>

      <Days records={records} now={now} />

      <section aria-label="Details" className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="section-title">This month by</h2>
          <Segmented label="Group by" value={by} onChange={setBy} options={[["model", "Model"], ["project", "Project"], ["chat", "Chat"]]} />
        </div>
        <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="Usage table">
          <table className="w-full min-w-[30rem] text-left text-sm tabular-nums">
            <thead><tr className="border-b border-edge">{[by[0]!.toUpperCase() + by.slice(1), "Messages", "Sent", "Answers", "Left out", "Cost"].map((h) => <th key={h} className="py-2 pr-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody>{groups.map((g) => (
              <tr key={g.name} className="border-b border-line"><td className="max-w-48 truncate py-2 pr-3">{g.name}</td><td className="pr-3">{g.requests}</td><td className="pr-3">{about(g.sent)}</td><td className="pr-3">{about(g.output)}</td><td className="pr-3">{about(g.leftOut)}</td><td>{cost(g)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      <p className="mt-6 text-sm text-soft">{preview && "Costs in this preview are invented. "}Message counts are exact and include retries. Token numbers are estimates: about 4 characters for each token in English, and fewer in many other languages. Costs are estimates from listed prices, and a company&apos;s real bill can differ or arrive later. Counts are for this browser only.</p>
    </Page>
  );
}

function Limit({ spent, unknown }: { spent: number; unknown: number }) {
  const limit = useWs((s) => s.settings.monthlyLimit);
  if (limit === null) return <p className="mt-6 text-sm">No spending limit is set. <a href="#/settings/saving" className="text-accent underline">Set a monthly limit</a></p>;
  const share = limit ? Math.min(100, (spent / limit) * 100) : 100;
  const close = share >= 80;
  return (
    <section aria-label="Spending limit" className="mt-8">
      <div className="flex justify-between gap-3 text-sm"><h2 className="font-semibold">Monthly spending limit</h2><span>{formatCost(spent)} of ${limit.toFixed(2)}</span></div>
      <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-side" role="progressbar" aria-label="Spending limit used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)}><span className={`block h-full rounded-full ${close ? "bg-bad" : "bg-accent"}`} style={{ width: `${share}%` }} /></div>
      <p className={`mt-1.5 text-sm ${close ? "font-semibold text-bad" : "text-soft"}`}>
        {share >= 100 ? "The limit is used up. Free models still work." : close ? "You're close to the limit. Paid messages stop when it is reached." : "Paid messages stop when this is reached. Free models keep working."} <a href="#/settings/saving" className="text-accent underline">Change it</a>
        {unknown > 0 && ` ${unknown} message${unknown === 1 ? " has" : "s have"} an unknown cost and ${unknown === 1 ? "isn't" : "aren't"} included.`}
      </p>
    </section>
  );
}

/** Messages per day. One series, so one color and no legend. */
function Days({ records, now }: { records: UsageRecord[]; now: number }) {
  const [active, setActive] = useState<number | null>(null);
  const days = Array.from({ length: DAYS }, (_, i) => {
    const start = new Date(dayStart(now));
    start.setDate(start.getDate() - (DAYS - 1 - i));
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { date: start, ...summarizeUsage(records.filter((r) => r.at < end.getTime()), start.getTime()) };
  });
  // One or two bars don't show anything the numbers above don't.
  if (days.filter((d) => d.requests).length < 3) return null;
  const most = Math.max(...days.map((d) => d.requests), 1);
  const label = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const shown = days[active ?? DAYS - 1]!;
  return (
    <section aria-label="Messages per day" className="mt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="section-title">Messages per day</h2><p className="text-sm text-soft" role="status">{label(shown.date)}: {shown.requests} message{shown.requests === 1 ? "" : "s"}, {about(shown.sent)} tokens sent</p></div>
      <div className="mt-3 flex h-32 gap-0.5 border-b border-edge" onMouseLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <button key={i} type="button" aria-label={`${label(d.date)}: ${d.requests} messages`} className="group flex h-full min-w-0 flex-1 items-end justify-center" onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
            <span className={`w-full max-w-7 rounded-t-[4px] bg-accent transition-opacity ${active !== null && active !== i ? "opacity-40" : ""}`} style={{ height: `${(d.requests / most) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-soft"><span>{label(days[0]!.date)}</span><span>Most in one day: {most}</span><span>Today</span></div>
    </section>
  );
}
