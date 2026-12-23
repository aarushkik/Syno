"use client";
import { useRef, useState } from "react";
import { go, ws } from "./hooks";

const MAX_BYTES = 200_000_000;

export function ImportButton() {
  const input = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState("");
  const read = async (file: File) => {
    try {
      if (file.size > MAX_BYTES) throw new Error("This file is too big to import.");
      setNote("Importing…");
      const result = await ws.importData(await file.text());
      await ws.updateSettings({ welcomed: true });
      setNote(`Imported ${result.projects} project${result.projects === 1 ? "" : "s"} and ${result.chats} chat${result.chats === 1 ? "" : "s"}. They are in the list of projects and chats.`);
      if (result.projectId) go(`/project/${result.projectId}`);
    } catch (error) {
      setNote(ws.get().storageProblem ? "Nothing was imported." : error instanceof Error ? error.message : "The import didn't work.");
    }
  };
  return (
    <>
      <button className="btn" onClick={() => input.current?.click()}>Import a file</button>
      <input ref={input} type="file" hidden accept=".json" aria-label="Import a file" onChange={(e) => {
        const [file] = e.target.files ?? [];
        e.target.value = "";
        if (file) void read(file);
      }} />
      <p role="status" className="basis-full empty:hidden">{note}</p>
    </>
  );
}
