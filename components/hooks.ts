"use client";
import { useSyncExternalStore } from "react";
import { browserLocks } from "@/lib/app/locks";
import { createWorkspace, type State } from "@/lib/app/workspace";
import { api } from "@/lib/client/api";
import { createIndexedDbStorage } from "@/lib/storage/indexeddb";

export const ws = createWorkspace(createIndexedDbStorage(), api, browserLocks());
const initial = ws.get();

/** Reads part of the app's data and updates when that part changes. */
export function useWs<T>(select: (state: State) => T): T {
  return useSyncExternalStore(ws.subscribe, () => select(ws.get()), () => select(initial));
}

const onHash = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
export const useHash = () => useSyncExternalStore(onHash, () => window.location.hash, () => "");
export const go = (path: string) => {
  window.location.hash = path;
};

const wide = "(min-width: 1024px)";
const onWide = (listener: () => void) => {
  const query = window.matchMedia(wide);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
export const useWide = () => useSyncExternalStore(onWide, () => window.matchMedia(wide).matches, () => true);

export const about = (n: number) => `about ${Math.round(n).toLocaleString("en-US")}`;
/** For actions whose failure is already shown in the storage warning. */
export const run = (action: Promise<unknown>) => void action.catch(() => {});
