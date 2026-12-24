export type ConnectorItem = { id: string; title: string; detail?: string; at?: number };
/** Settings a person types, like a project name. Never passwords or keys: those belong on a server. */
export type ConnectorSetup = Record<string, string>;

/**
 * One app that Syntavi can read from. To add one, implement this and list it in index.ts.
 *
 * Items become ordinary files, so "What gets sent", private files, and blocked companies all apply to them.
 * A connector that needs a sign-in must keep its tokens on the server and call the app from there. It must
 * never put a key in this code, in `setup`, or in anything sent to the browser.
 */
export interface Connector {
  id: string;
  name: string;
  about: string;
  category: "Files" | "Messages" | "Work" | "Code";
  /** "live" reads the real app. "sample" shows made-up items until a real connection is added. */
  kind: "live" | "sample";
  /** What it can see, in plain words. Shown before connecting. */
  reads: string[];
  /** What a person has to fill in to connect. */
  fields?: { key: string; label: string; placeholder: string }[];
  /** Returns what is wrong with the settings, or null. */
  checkSetup?(setup: ConnectorSetup): string | null;
  /** An empty query lists recent or top items. Throws a message to show when it fails. */
  search(query: string, setup: ConnectorSetup, signal: AbortSignal): Promise<ConnectorItem[]>;
  /** Reads one item as text. The name needs an ending that the file rules allow. */
  open(itemId: string, setup: ConnectorSetup, signal: AbortSignal): Promise<{ name: string; text: string }>;
}
