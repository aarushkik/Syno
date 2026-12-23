"use client";
import { useState } from "react";
import type { Chat, Scope, StoredFile } from "@/lib/storage/types";
import { FileButton } from "./Composer";
import { run, useWs, ws } from "./hooks";
import { Confirm } from "./Modal";

const NONE: StoredFile[] = [];
const size = (bytes: number) => (bytes < 1024 ? `${bytes} bytes` : `${Math.round(bytes / 1024)} KB`);

/** The files of a project or chat. With a chat, each file can also be removed from or forced into requests. */
export function FileList({ scope, chat }: { scope: Scope; chat?: Chat }) {
  const files = useWs((s) => s.files[scope]) ?? NONE;
  const models = useWs((s) => s.models) ?? [];
  const [problem, setProblem] = useState("");
  const [deleting, setDeleting] = useState<StoredFile | null>(null);
  return (
    <section aria-label="Files" className="mt-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold">{scope.startsWith("project:") ? "Project files" : "Files in this chat"}</h3>
        {!chat && <FileButton scope={scope} onProblem={setProblem} />}
      </div>
      <p role="alert" className="text-bad">{problem}</p>
      {!files.length && <p className="mt-1 text-sm text-soft">No files yet. Choose Add file. Text, Markdown, CSV, JSON, and code files up to 1 MB work.</p>}
      <ul>
        {files.map((file) => {
          const choice = chat?.removed.includes(file.id) ? "removed" : chat?.forced.includes(file.id) ? "forced" : null;
          return (
            <li key={file.id} className="border-b border-line py-2.5">
              <p className="flex gap-2"><span className="min-w-0 flex-1 truncate font-semibold">{file.name}</span><span className="text-sm text-soft">{size(file.size)}</span></p>
              {choice && <p className="text-sm text-soft">{choice === "removed" ? "You removed this file from this chat." : "Always included when it fits."}</p>}
              <div className="-ml-1.5">
                {chat && (choice ? <button className="link" aria-label={`Undo your choice for ${file.name}`} onClick={() => run(ws.setChoice(chat.id, file.id, null))}>Undo</button> : (
                  <>
                    <button className="link" aria-label={`Remove ${file.name} from this chat`} onClick={() => run(ws.setChoice(chat.id, file.id, "removed"))}>Remove</button>
                    <button className="link" aria-label={`Always include ${file.name}`} onClick={() => run(ws.setChoice(chat.id, file.id, "forced"))}>Always include</button>
                  </>
                ))}
                <button className="link" aria-label={`Delete ${file.name}`} onClick={() => setDeleting(file)}>Delete</button>
              </div>
              {models.length > 0 && <details className="mt-1">
                <summary className="text-sm text-accent">{file.blockedModels.length ? `Blocked from ${file.blockedModels.length} model${file.blockedModels.length > 1 ? "s" : ""}` : "Block from some models"}</summary>
                <fieldset className="mt-1">
                  <legend className="sr-only">Models that must not get {file.name}</legend>
                  {models.map((m) => (
                    <label key={m.id} className="flex min-h-9 items-center gap-2">
                      <input type="checkbox" className="size-5 accent-accent" checked={file.blockedModels.includes(m.id)}
                        onChange={(e) => run(ws.updateFile({ ...file, blockedModels: e.target.checked ? [...file.blockedModels, m.id] : file.blockedModels.filter((x) => x !== m.id) }))} />
                      Block {m.name}
                    </label>
                  ))}
                  <p className="text-sm text-soft">This blocks the file itself. Answers and pins that already quote it can still be sent.</p>
                </fieldset>
              </details>}
            </li>
          );
        })}
      </ul>
      {deleting && <Confirm title="Delete this file?" text={`“${deleting.name}” will be deleted${scope.startsWith("project:") ? " from every chat in this project" : ""}. The original on your computer isn't touched.`} action="Delete file"
        onClose={() => setDeleting(null)} onConfirm={() => run(ws.deleteFile(scope, deleting.id))} />}
    </section>
  );
}
