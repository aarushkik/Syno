"use client";
import { useSyncExternalStore } from "react";

/** What Chrome and Edge send when the site can be installed. Safari and Firefox never do. */
type InstallEvent = Event & { prompt: () => Promise<unknown> };

let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
const change = (next: InstallEvent | null) => { offer = next; listeners.forEach((tell) => tell()); };

// It comes once, soon after the page opens, so this listens from the start and keeps it for Settings.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); change(e as InstallEvent); });
  window.addEventListener("appinstalled", () => change(null));
}

/** Asks the browser to install the site, or null when it can't or already did. */
export function useInstall(): (() => void) | null {
  const event = useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell); }, () => offer, () => null);
  // Each offer works only once.
  return event && (() => { change(null); void event.prompt(); });
}
