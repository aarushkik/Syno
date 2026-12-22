import { expect, test } from "@playwright/test";
import { panel, send, startEmptyChat, watchRequests } from "./helpers";

const noSidewaysScroll = async (page: import("@playwright/test").Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("welcome, then the sample project", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  await expect(page.getByText("saved only in this browser")).toBeVisible();
  await expect(page.getByText("sends your chat to a different company")).toBeVisible();
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await expect(panel(page).locator("[data-kind=pin]")).toContainText("chapters 4 to 6");
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/mitochondria/);
  await page.screenshot({ path: "test-results/sample.png" });
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => requests.length).toBe(1);
  expect(JSON.stringify(requests[0])).toContain("turn sugar and oxygen into energy");
});

test("settings are used and remembered", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  await page.goto("/#/settings");
  await page.getByLabel("Short").check();
  await page.getByLabel("Dark").check();
  await page.getByLabel("Model for new chats").selectOption("demo/thinker");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.getByLabel("Dark")).toBeChecked();
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(page.getByLabel("Model", { exact: true })).toHaveValue("demo/thinker");
  await send(page, "hi");
  expect(requests[0]!.messages[0]!.content).toContain("Keep answers short");
  await page.screenshot({ path: "test-results/dark.png" });
});

test("usage counts messages and marks estimates", async ({ page }) => {
  await startEmptyChat(page);
  await send(page, "one");
  await page.getByRole("link", { name: "Usage" }).click();
  await expect(page.getByText("1 message sent")).toBeVisible();
  await expect(page.getByText(/token numbers are estimates/)).toBeVisible();
  await expect(page.getByRole("definition").first()).toContainText("about");
});

test("delete all data needs a confirmation and brings back the welcome", async ({ page }) => {
  await startEmptyChat(page);
  await page.goto("/#/settings");
  await page.getByRole("button", { name: "Delete all data" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByRole("button", { name: "Delete all data" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("button", { name: "Try the sample project" })).toBeVisible();
});

test("works with only the keyboard", async ({ page }) => {
  await startEmptyChat(page);
  await expect(page.getByLabel("Message", { exact: true })).toBeFocused();
  await page.keyboard.type("line one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("line two");
  await page.keyboard.press("Enter");
  await expect(page.locator("article[data-role=user]")).toContainText("line one\nline two");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
});

test("fits a 360px phone, with both side panels sliding in", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto("/");
  await noSidewaysScroll(page);
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await send(page, "Tell me about cells");
  await noSidewaysScroll(page);
  await page.screenshot({ path: "test-results/phone.png" });
  await expect(panel(page)).not.toBeVisible();
  await page.getByRole("button", { name: /^What gets sent/ }).click();
  await expect(panel(page)).toBeInViewport();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/phone-panel.png" });
  await page.keyboard.press("Escape");
  await expect(panel(page)).not.toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await noSidewaysScroll(page);
  await page.goto("/#/usage");
  await noSidewaysScroll(page);
});
