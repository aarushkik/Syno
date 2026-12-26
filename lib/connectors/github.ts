import { FILE_TYPES, MAX_FILE_BYTES } from "@/lib/app/file-rules";
import type { Connector, ConnectorSetup } from "./types";

// Reads public projects with GitHub's open API. It uses no account and no key.

const NEED = "Type a project as owner/project, like vercel/next.js.";
const MAX_RESULTS = 60;
type Entry = { path: string; size: number };
const listed = new Map<string, { at: number; files: Entry[] }>();
const KEEP_MS = 5 * 60_000;

function repoOf(setup: ConnectorSetup): string | null {
  const text = (setup.repo ?? "").trim().replace(/^https:\/\/github\.com\//i, "");
  const repo = /^([\w.-]+\/[\w.-]+?)(?:\.git)?(?:\/(?:tree|blob)\/[\w./-]*)?\/?$/.exec(text)?.[1];
  // Names made only of dots would point somewhere else.
  return repo && repo.split("/").every((part) => /[^.]/.test(part)) ? repo : null;
}

async function get(url: string, signal: AbortSignal): Promise<Response> {
  const res = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" }).catch(() => { throw new Error("Couldn't reach GitHub. Check your internet connection."); });
  if (res.status === 404) throw new Error("GitHub can't find that. Check the name. Private projects don't work here yet.");
  if (res.status === 403 || res.status === 429) throw new Error("GitHub's hourly limit for visitors is used up. Try again later.");
  if (!res.ok) throw new Error("GitHub had a problem. Try again in a minute.");
  return res;
}

async function files(repo: string, signal: AbortSignal): Promise<Entry[]> {
  const known = listed.get(repo);
  if (known && Date.now() - known.at < KEEP_MS) return known.files;
  const { tree = [] } = (await (await get(`https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`, signal)).json()) as { tree?: { path: string; type: string; size?: number }[] };
  const found = tree.filter((f) => f.type === "blob" && (f.size ?? 0) <= MAX_FILE_BYTES && FILE_TYPES.includes(f.path.split(".").pop()!.toLowerCase())).map((f) => ({ path: f.path, size: f.size ?? 0 }));
  listed.set(repo, { at: Date.now(), files: found });
  return found;
}

export const github: Connector = {
  id: "github",
  name: "GitHub",
  about: "Add code and documents from any public project.",
  category: "Code",
  kind: "live",
  reads: ["File names and text in the one public project you name", "Nothing private. It uses no account"],
  fields: [{ key: "repo", label: "Public project", placeholder: "owner/project" }],
  checkSetup: (setup) => (repoOf(setup) ? null : NEED),
  async search(query, setup, signal) {
    const repo = repoOf(setup);
    if (!repo) throw new Error(NEED);
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return (await files(repo, signal))
      .filter((f) => words.every((w) => f.path.toLowerCase().includes(w)))
      .sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path))
      .slice(0, MAX_RESULTS)
      .map((f) => ({ id: f.path, title: f.path, detail: `${repo}, ${Math.max(1, Math.round(f.size / 1024))} KB` }));
  },
  async open(path, setup, signal) {
    const repo = repoOf(setup);
    if (!repo) throw new Error(NEED);
    const res = await get(`https://raw.githubusercontent.com/${repo}/HEAD/${path.split("/").map(encodeURIComponent).join("/")}`, signal);
    return { name: path.split("/").pop()!, text: await res.text() };
  },
};
