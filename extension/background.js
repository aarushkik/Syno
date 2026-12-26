// Opens Syntavi with the text you selected, or with what you typed in the page's message box.
// The text travels after the # in the address, so it is not sent to any server on the way.
const DEFAULT_ADDRESS = "http://localhost:3000";
const MAX = 100_000;

/** Runs in the page, only after a click. */
function readPage() {
  const selected = String(getSelection()).trim();
  if (selected) return selected;
  const textOf = (el) => (el ? (el.value ?? el.innerText ?? "").trim() : "");
  const active = document.activeElement;
  if (active?.matches?.("textarea, [contenteditable='true']") && textOf(active)) return textOf(active);
  return [...document.querySelectorAll("[contenteditable='true'], textarea")].map(textOf).find(Boolean) ?? "";
}

async function open(text) {
  const { address } = await chrome.storage.sync.get({ address: DEFAULT_ADDRESS });
  const query = new URLSearchParams({ text: text.slice(0, MAX) });
  await chrome.tabs.create({ url: `${address.replace(/\/+$/, "")}/${text ? `#/new?${query}` : ""}` });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "send", title: "Send to Syntavi", contexts: ["selection"] });
});
chrome.contextMenus.onClicked.addListener((info) => open(info.selectionText ?? ""));
chrome.action.onClicked.addListener(async (tab) => {
  let text = "";
  try {
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage });
    text = result?.result ?? "";
  } catch {
    // Browser pages can't be read. Syntavi still opens.
  }
  await open(text);
});
