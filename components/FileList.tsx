"use client";
import { Ban, Ellipsis, Eye, FileText, Lock, MinusCircle, Pin, PinOff, Plug, RefreshCw, Trash2, Undo2, Unlock, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { Chat, Scope, StoredFile } from "@/lib/storage/types";
import { readFile } from "@/lib/files/read";
import { addFiles, FileInput } from "./Composer";
import { AppPicker } from "./AppPicker";
import { run, useWs, ws } from "./hooks";
import { Confirm, Modal } from "./Modal";
import { Menu, Toggle } from "./ui";

const NONE: StoredFile[] = [];
export const fileSize = (bytes: number) => (bytes < 1024 ? `${bytes} bytes` : bytes < 1_048_576 ? `${Math.round(bytes / 1024)} KB` : bytes < 1_073_741_824 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.round(bytes / 1_073_741_824)} GB`);

/** The files of a project or chat. With a chat, each file can also be removed from or forced into requests. */
export function FileList({ scope, chat }: { scope: Scope; chat?: Chat }) {
  const files = useWs((s) => s.files[scope]) ?? NONE;
  const [problem, setProblem] = useState("");
  const [deleting, setDeleting] = useState<StoredFile | null>(null);
  const [picking, setPicking] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const replacing = useRef<StoredFile | null>(null);
  const folders = [...Map.groupBy(files, (f) => f.folder)].sort(([a], [b]) => a.localeCompare(b));
  const opened = files.find((f) => f.id === openId);

  const replace = async ([picked]: File[]) => {
    const file = replacing.current;
    if (!file || !picked) return;
    try {
      await ws.replaceFile(file, picked.name, await readFile(picked));
      setProblem("");
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "The file couldn't be replaced.");
    }
  };

  return (
    <section aria-label="Files" className="mt-8">
      <div className="flex items-center justify-between gap-2">
        <h2 className="section-title">{scope.startsWith("project:") ? "Files" : "Files in this chat"}</h2>
        {!chat && <span className="flex gap-2"><button type="button" className="btn" onClick={() => setPicking(true)}><Plug size={16} aria-hidden />From apps</button><FileInput onFiles={(picked) => void addFiles(scope, picked).then(setProblem)}>{(open) => <button type="button" className="btn" onClick={open}><Upload size={16} aria-hidden />Add file</button>}</FileInput></span>}
      </div>
      <p role="alert" className="text-sm text-bad">{problem}</p>
      {!files.length && <p className="mt-1 text-sm text-soft">No files yet. Choose Add file. PDF, Word, PowerPoint, and text files work.</p>}
      <FileInput label="Replace file" multiple={false} onFiles={(picked) => void replace(picked)}>
        {(pick) => folders.map(([folder, list]) => (
          <div key={folder}>
            {folder && <h3 className="mt-3 text-xs font-bold text-soft">{folder}</h3>}
            <ul>
              {list.map((file) => {
                const choice = chat?.removed.includes(file.id) ? "removed" : chat?.forced.includes(file.id) ? "forced" : null;
                return (
                  <li key={file.id} className="flex items-center gap-2 border-b border-line py-1.5">
                    <FileText size={18} aria-hidden className="shrink-0 text-soft" />
                    <button type="button" className="min-w-0 flex-1 rounded-sm py-1 text-left hover:text-accent" onClick={() => setOpenId(file.id)}>
                      <span className="block truncate text-sm font-medium">{file.name}</span>
                      <span className="flex flex-wrap gap-x-2 text-xs text-soft">
                        <span>{fileSize(file.size)}</span>
                        {file.source && <span>from {file.source.title.split(":")[0]}</span>}
                        {file.version > 1 && <span>version {file.version}</span>}
                        {file.private && <span className="inline-flex items-center gap-1"><Lock size={12} aria-hidden />Private</span>}
                        {file.pinned && !file.private && <span>Always sent</span>}
                        {file.blockedModels.length > 0 && <span>Blocked from {file.blockedModels.length}</span>}
                        {choice && <span className="text-bad">{choice === "removed" ? "Removed from this chat" : "Always in this chat"}</span>}
                      </span>
                    </button>
                    <Menu label={`Options for ${file.name}`} icon={Ellipsis} items={[
                      { label: "Open", icon: Eye, onSelect: () => setOpenId(file.id) },
                      { label: "Replace with a new version", icon: RefreshCw, onSelect: () => { replacing.current = file; pick(); } },
                      ...(chat ? [
                        choice ? { label: "Undo my choice for this chat", icon: Undo2, onSelect: () => run(ws.setChoice(chat.id, file.id, null)) } : { label: "Remove from this chat", icon: MinusCircle, onSelect: () => run(ws.setChoice(chat.id, file.id, "removed")) },
                      ] : []),
                      null,
                      file.pinned ? { label: "Stop always sending", icon: PinOff, onSelect: () => run(ws.updateFile({ ...file, pinned: false })) } : { label: "Always send", icon: Pin, hint: "Whenever it fits", onSelect: () => run(ws.updateFile({ ...file, pinned: true })) },
                      file.private ? { label: "Let AIs read it", icon: Unlock, onSelect: () => run(ws.updateFile({ ...file, private: false })) } : { label: "Make private", icon: Lock, hint: "Never sent to any AI", onSelect: () => run(ws.updateFile({ ...file, private: true })) },
                      { label: "Block from some models", icon: Ban, onSelect: () => setOpenId(file.id) },
                      null,
                      { label: "Delete", icon: Trash2, danger: true, onSelect: () => setDeleting(file) },
                    ]} />
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </FileInput>
      {picking && <AppPicker scope={scope} onClose={() => setPicking(false)} />}
      {opened && <FileDialog file={opened} onClose={() => setOpenId(null)} />}
      {deleting && <Confirm title="Delete this file?" text={`“${deleting.name}” and its older versions will be deleted${scope.startsWith("project:") ? " from every chat in this project" : ""}. The original on your computer isn't touched.`} action="Delete file"
        onClose={() => setDeleting(null)} onConfirm={() => run(ws.deleteFile(scope, deleting.id))} />}
    </section>
  );
}

const PREVIEW = 20_000;

function FileDialog({ file, onClose }: { file: StoredFile; onClose: () => void }) {
  const models = useWs((s) => s.models) ?? [];
  const [version, setVersion] = useState(file.version);
  const [problem, setProblem] = useState("");
  const text = version === file.version ? file.text : file.history.find((h) => h.version === version)?.text ?? file.text;
  return (
    <Modal title={file.name} onClose={onClose} wide>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-soft">
        <span>{fileSize(file.size)}</span>
        {file.history.length > 0 && (
          <label className="flex items-center gap-2">Version
            <select className="field w-auto py-1 text-sm" value={version} onChange={(e) => setVersion(Number(e.target.value))}>
              <option value={file.version}>{file.version} (used now)</option>
              {file.history.map((h) => <option key={h.version} value={h.version}>{h.version}, replaced {new Date(h.savedAt).toLocaleDateString()}</option>)}
            </select>
          </label>
        )}
        {version !== file.version && <button type="button" className="btn" onClick={() => ws.restoreFile(file, version).then(() => setVersion(file.version + 1), () => setProblem("That version couldn't be restored."))}>Use this version again</button>}
      </div>
      <p role="alert" className="text-sm text-bad">{problem}</p>
      <pre tabIndex={0} aria-label="File text" className="mt-3 max-h-[36dvh] overflow-auto whitespace-pre-wrap rounded-md border border-line bg-side p-3 font-mono text-xs wrap-anywhere">{text.slice(0, PREVIEW) || "This file is empty."}{text.length > PREVIEW && `\n\n[${(text.length - PREVIEW).toLocaleString("en-US")} more characters]`}</pre>
      <label className="mt-4 block text-sm font-medium">Folder
        <input className="field mt-1 font-normal" value={file.folder} maxLength={60} placeholder="No folder" onChange={(e) => run(ws.updateFile({ ...file, folder: e.target.value }))} />
      </label>
      <div className="mt-2 text-sm">
        <Toggle label="Private" help="Never sent to any AI" checked={file.private} onChange={(on) => run(ws.updateFile({ ...file, private: on }))} />
        <Toggle label="Always send" help="Sent with every message, when it fits" checked={file.pinned} onChange={(on) => run(ws.updateFile({ ...file, pinned: on }))} />
      </div>
      {models.length > 0 && !file.private && (
        <fieldset className="mt-2 text-sm">
          <legend className="font-medium">Block from these models</legend>
          <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
            {models.map((m) => (
              <label key={m.id} className="flex min-h-9 items-center gap-2">
                <input type="checkbox" className="size-5 accent-accent" checked={file.blockedModels.includes(m.id)}
                  onChange={(e) => run(ws.updateFile({ ...file, blockedModels: e.target.checked ? [...file.blockedModels, m.id] : file.blockedModels.filter((x) => x !== m.id) }))} />
                Block {m.name}
              </label>
            ))}
          </div>
          <p className="text-soft">This blocks the file itself. Answers and pins that already quote it can still be sent.</p>
        </fieldset>
      )}
      <div className="mt-5 flex justify-end"><button type="button" className="btn-main" onClick={onClose}>Done</button></div>
    </Modal>
  );
}
