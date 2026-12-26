import { expect, test, type Page } from "@playwright/test";
import { answers, menu, messageMenu, panel, questions, send, startEmptyChat, watchRequests } from "./helpers";

const EVIL = `<img src=x onerror="window.hacked=1"><script>window.hacked=1</script><svg onload="window.hacked=1">[x](javascript:window.hacked=1)`;
const notHacked = async (page: Page) => {
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => (window as { hacked?: number }).hacked)).toBeUndefined();
  await expect(page.locator("img[src=x], svg[onload], a[href^='javascript']")).toHaveCount(0);
};

test("two real tabs: both keep their work and show each other's", async ({ page, context }) => {
  await startEmptyChat(page);
  await send(page, "from tab one");
  const second = await context.newPage();
  await second.goto(page.url());
  await expect(questions(second)).toHaveCount(1);
  await send(second, "from tab two");
  await expect(questions(page)).toHaveCount(2);
  await send(page, "back in tab one");
  await expect(questions(second)).toHaveCount(3);
  await page.reload();
  await expect(questions(page)).toContainText(["from tab one", "from tab two", "back in tab one"]);
});

test("closing the tab in the middle of an answer keeps the question and the text so far", async ({ page, context }) => {
  await page.route("**/api/chat", () => {}); // never answers
  await startEmptyChat(page);
  await send(page, "my question", false);
  await expect(questions(page)).toContainText("my question"); // shown only once it is saved
  const url = page.url();
  await page.close();
  const again = await context.newPage();
  await again.goto(url);
  await expect(questions(again)).toContainText("my question");
  await expect(answers(again)).toContainText("Incomplete");
  await expect(again.getByRole("button", { name: "Send", exact: true })).toBeVisible();
});

test("full storage: says so, sends nothing, and keeps what you typed", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  await send(page, "saved before");
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    Object.assign(window, { makeRoom: () => { IDBObjectStore.prototype.put = put; } });
    IDBObjectStore.prototype.put = () => { throw new DOMException("full", "QuotaExceededError"); };
  });
  await page.getByLabel("Message", { exact: true }).fill("not saved yet");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "storage is full" })).toHaveCount(1);
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("not saved yet");
  // Let that try finish. Freeing space too early would make it succeed.
  await page.waitForTimeout(500);
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
  expect(requests).toHaveLength(1);
  await expect(questions(page)).toHaveCount(1);
  await page.evaluate(() => (window as unknown as { makeRoom(): void }).makeRoom());
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(questions(page)).toHaveCount(2);
  await expect(page.getByText("storage is full")).toHaveCount(0);
});

test("script code in messages, names, files, and pins never runs", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill(EVIL.slice(0, 100));
  await page.getByRole("button", { name: "Create project" }).click();
  await page.getByLabel("Instructions").fill(EVIL);
  await page.locator("main input[aria-label='Add file']").setInputFiles({ name: `<img src=x onerror="window.hacked=1">.md`, mimeType: "text/markdown", buffer: Buffer.from(EVIL) });
  await expect(page.getByText(".md", { exact: false }).first()).toBeVisible();
  await notHacked(page);
  await page.getByRole("button", { name: "New chat in this project" }).click();
  await send(page, EVIL);
  await messageMenu(questions(page), /^Pin/);
  await expect(panel(page).locator("[data-kind=pin]")).toHaveCount(1);
  await notHacked(page);
  await page.reload();
  await expect(questions(page)).toHaveCount(1);
  await notHacked(page);
});

test("a project moves to another browser through a file", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/mitochondria/);
  await send(page, "move me");
  await page.getByRole("link", { name: "Sample: Biology test" }).first().click();
  const download = page.waitForEvent("download");
  await menu(page, "Project options", /^Export project/);
  const path = await (await download).path();
  const other = await (await browser.newContext()).newPage();
  await other.goto(`${page.url().split("#")[0]!}#/settings/data`);
  await other.locator("input[type=file]").setInputFiles({ name: "wrong.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(other.getByText("isn't a Syntavi export file")).toBeVisible();
  await other.locator("input[type=file]").setInputFiles(path);
  await expect(other.getByRole("heading", { level: 1 })).toHaveText("Sample: Biology test");
  await expect(other.getByLabel("Goals, number 1")).toHaveValue(/chapters 4 to 6/);
  await other.getByRole("link", { name: "Sample chat" }).first().click();
  await expect(questions(other)).toContainText("move me");
});
