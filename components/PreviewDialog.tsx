"use client";
import { Modal } from "./Modal";

/** Runs a page a model wrote, in a frame that can't reach Syntavi, your chats, or your files. */
export function PreviewDialog({ page, onClose }: { page: string; onClose: () => void }) {
  return (
    <Modal title="Preview" onClose={onClose} size="max">
      <p className="mt-1 text-sm text-soft">This runs by itself, away from your chats. It can&apos;t load anything from the internet, so linked pictures and fonts are missing.</p>
      <iframe title="Page preview" sandbox="allow-scripts" srcDoc={page} className="mt-3 h-[62dvh] w-full rounded-md border border-line bg-white" />
      <div className="mt-3 flex justify-end"><button type="button" className="btn-main" onClick={onClose}>Done</button></div>
    </Modal>
  );
}
