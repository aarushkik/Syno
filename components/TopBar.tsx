"use client";
import { useState } from "react";
import { ERROR_CODES } from "@/lib/validate";
import { useWs } from "./hooks";
import { Modal } from "./Modal";

export function TopBar({ devMenu, onMenu }: { devMenu: boolean; onMenu: () => void }) {
  const status = useWs((s) => s.status);
  const demo = useWs((s) => s.models?.some((m) => m.provider.startsWith("Demo")) ?? false);
  const noAi = useWs((s) => s.models?.length === 0);
  const [testing, setTesting] = useState(false);
  const left = !status || status.messagesLeft === null ? "unknown"
    : status.dailyLimit === null ? `${status.messagesLeft} messages left today` : `${status.messagesLeft} of ${status.dailyLimit} messages left today`;
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-3 py-1.5 sm:px-4">
      <button className="btn lg:hidden" onClick={onMenu}>Menu</button>
      <span className="text-lg font-bold">Syntavi</span>
      {demo && <span className="rounded border border-edge px-1.5 text-sm text-soft" title="Answers are invented. No real AI is connected.">Demo</span>}
      <span className="ml-auto text-sm" data-testid="messages-left">{noAi ? "No AI connected" : left === "unknown" ? "Messages left today: unknown" : left}</span>
      {devMenu && <button className="btn" onClick={() => setTesting(true)}>Test errors</button>}
      {testing && <DevMenu onClose={() => setTesting(false)} />}
    </header>
  );
}

function DevMenu({ onClose }: { onClose: () => void }) {
  const [late, setLate] = useState(false);
  const [note, setNote] = useState("");
  return (
    <Modal title="Test errors" onClose={onClose}>
      <p className="mt-2 text-soft">For developers. Pick one, then send a message. Only that message will fail.</p>
      <label className="mt-3 flex items-center gap-2"><input type="checkbox" className="size-5 accent-accent" checked={late} onChange={(e) => setLate(e.target.checked)} />Fail halfway through the answer</label>
      <div className="mt-3 flex flex-wrap gap-2">
        {ERROR_CODES.map((code) => (
          <button key={code} className="btn font-mono text-sm" onClick={async () => {
            const res = await fetch("/api/dev/next-error", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, afterSomeText: late }) }).catch(() => null);
            if (res?.ok) onClose();
            else setNote("That didn't work. Is the server running?");
          }}>{code}</button>
        ))}
      </div>
      <p role="status" className="mt-3 text-bad">{note}</p>
      <div className="mt-2 flex justify-end"><button className="btn" onClick={onClose}>Close</button></div>
    </Modal>
  );
}
