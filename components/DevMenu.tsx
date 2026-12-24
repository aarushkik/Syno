"use client";
import { useState } from "react";
import { ERROR_CODES } from "@/lib/validate";
import { Modal } from "./Modal";

/** Only shown to developers. Makes the demo AI fail once. */
export function DevMenu({ onClose }: { onClose: () => void }) {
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
