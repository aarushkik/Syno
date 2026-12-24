import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { answers, questions, send, watchRequests } from "./helpers";

test("paste a chat from Claude and continue it with another model", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Bring in from Claude" }).click();
  await page.getByLabel(/Paste a prompt/).fill("You said:\nHow do plants eat?\nClaude responded:\nThey make sugar <img src=x onerror=window.hacked=1>");
  await expect(page.getByText("This is a chat with 2 messages")).toBeVisible();
  await page.getByRole("button", { name: "Import chat" }).click();
  await expect(page.getByRole("article", { name: "Claude" })).toContainText("They make sugar");
  expect(requests).toHaveLength(0);
  await send(page, "And at night?");
  expect(JSON.stringify(requests[0])).toContain("They make sugar");
  await expect(answers(page)).toHaveCount(2);
  expect(await page.evaluate(() => (window as { hacked?: number }).hacked)).toBeUndefined();
});

test("import chosen chats from an export file", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Bring in from Claude" }).click();
  await page.getByRole("radio", { name: "Export file" }).check();
  const file = (value: unknown) => ({ name: "conversations.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(value)) });
  await page.getByLabel("Chat export file").setInputFiles(file({ no: 1 }));
  await expect(page.getByText("isn't a chat export file")).toBeVisible();
  const chat = (name: string) => ({ name, chat_messages: [{ sender: "human", text: `About ${name}` }, { sender: "assistant", text: "Sure" }] });
  await page.getByLabel("Chat export file").setInputFiles(file([chat("Plants"), chat("Stars"), chat("Rocks")]));
  await page.getByRole("checkbox", { name: /Stars/ }).check();
  await page.getByRole("button", { name: "Import 1" }).click();
  await expect(questions(page)).toContainText("About Stars");
  await expect(page.getByRole("navigation").getByRole("link", { name: "Plants" })).toHaveCount(0);
});

test("text sent by the browser button waits in the box and is never sent by itself", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto(`/#/new?${new URLSearchParams({ text: "From Claude: héllo & more" })}`);
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("From Claude: héllo & more");
  await page.waitForTimeout(300);
  expect(requests).toHaveLength(0);
  expect(page.url()).not.toContain("text=");
  await page.goBack().catch(() => {});
  await page.reload();
  await expect(page.getByRole("navigation").getByRole("link", { name: "New chat" })).toHaveCount(1);
});

test("the real browser extension carries a typed prompt over", async ({ browserName, baseURL }) => {
  test.setTimeout(90_000); // starting a second full browser is slow
  test.skip(browserName !== "chromium", "The extension is for Chrome and Edge.");
  const folder = resolve("extension");
  expect(existsSync(folder)).toBe(true);
  const context = await chromium.launchPersistentContext("", { channel: "chromium", args: [`--disable-extensions-except=${folder}`, `--load-extension=${folder}`] });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
    const opened = context.waitForEvent("page");
    await worker.evaluate(async (address) => {
      const api = (globalThis as unknown as { chrome: { storage: { sync: { set(v: object): Promise<void> } } }; open(text: string): Promise<void> });
      await api.chrome.storage.sync.set({ address });
      await api.open("My prompt & ideas\nline two");
    }, baseURL!);
    await expect((await opened).getByLabel("Message", { exact: true })).toHaveValue("My prompt & ideas\nline two");
    // It finds what was typed in a message box like Claude's.
    const read = await worker.evaluate(() => `(${String((globalThis as unknown as { readPage: () => string }).readPage)})()`);
    const site = await context.newPage();
    await site.setContent(`<p>Other text</p><div contenteditable="true">typed in Claude</div>`);
    expect(await site.evaluate(read)).toBe("typed in Claude");
  } finally {
    await context.close();
  }
});
