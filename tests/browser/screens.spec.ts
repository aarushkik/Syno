import { expect, test } from "@playwright/test";
import { answers, modelButton, more, openPanel, panel, pickModel, send, sideList, startEmptyChat, watchRequests } from "./helpers";

const noSidewaysScroll = async (page: import("@playwright/test").Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("welcome, then the sample project", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  await expect(page.getByText("saved only in this browser")).toBeVisible();
  await expect(page.getByText("go to the companies that run them")).toBeVisible();
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await openPanel(page);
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
  await page.getByRole("radio", { name: "Short" }).check();
  await page.getByRole("radio", { name: "Dark" }).check();
  await page.getByRole("link", { name: "AIs", exact: true }).click();
  await pickModel(page, "Claude");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  // Wait until the browser has written the last choice.
  await expect.poll(() => page.evaluate(() => new Promise<unknown>((done) => {
    const open = indexedDB.open("syntavi");
    open.onsuccess = () => {
      const read = open.result.transaction("settings").objectStore("settings").get("settings");
      read.onsuccess = () => { open.result.close(); done((read.result as { defaultModelId?: string } | undefined)?.defaultModelId); };
    };
  }))).toBe("demo/thinker");
  await page.reload();
  // The same tab is still open, and Back returns to the one before.
  await expect(page.getByRole("link", { name: "AIs", exact: true })).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
  await expect(page.getByRole("radio", { name: "Short" })).toBeChecked();
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(modelButton(page)).toHaveAccessibleName("All models, using Claude");
  await send(page, "hi");
  expect(requests[0]!.messages[0]!.content).toContain("Keep answers short");
  await page.screenshot({ path: "test-results/dark.png" });
});

test("usage counts messages and marks estimates", async ({ page }) => {
  await startEmptyChat(page);
  await send(page, "one");
  await more(page, "Usage");
  await expect(page.getByRole("definition").first()).toHaveText("1");
  await expect(page.getByText(/Token numbers are estimates/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Token saving" }).getByRole("definition").first()).toContainText("about");
});

test("delete all data needs a confirmation and brings back the welcome", async ({ page }) => {
  await startEmptyChat(page);
  await page.goto("/#/settings/data");
  await page.getByRole("button", { name: "Delete all data" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByRole("button", { name: "Delete all data" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("button", { name: "Try the sample project" })).toBeVisible();
});

test("works with only the keyboard", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New chat", exact: true }).click();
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
  await openPanel(page);
  await expect(panel(page)).toBeInViewport();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/phone-panel.png" });
  await page.keyboard.press("Escape");
  await expect(panel(page)).not.toBeVisible();
  await page.getByRole("button", { name: "Show side list" }).click();
  await sideList(page).getByRole("link", { name: "Settings" }).click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await noSidewaysScroll(page);
  await page.goto("/#/usage");
  await noSidewaysScroll(page);
});

test("the whole journey works with only the keyboard", async ({ page, browserName }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Try the sample project" })).toBeVisible();
  /** Presses Tab until the wanted control has focus. */
  const tabTo = async (name: RegExp, key = "Tab") => {
    for (let i = 0; i < 60; i++) {
      // Safari reaches buttons and links with Option+Tab, unless its settings are changed.
      await page.keyboard.press(browserName === "webkit" ? `Alt+${key}` : key);
      const focused = await page.evaluate(() => {
        const el = document.activeElement as HTMLInputElement | null;
        return el?.getAttribute("aria-label") ?? el?.labels?.[0]?.textContent ?? el?.textContent ?? "";
      });
      if (name.test(focused.trim())) return;
    }
    throw new Error(`Couldn't reach ${name} with ${key}`);
  };
  await tabTo(/^New project$/, "Shift+Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Keys only");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Keys only");
  await tabTo(/^Add to the notebook$/);
  await page.keyboard.type("Use no mouse");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Notebook" }).locator("mark")).toHaveText("Use no mouse");
  await tabTo(/^New chat in this project$/, "Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Message", { exact: true })).toBeFocused();
  await page.keyboard.type("hello");
  await page.keyboard.press("Enter");
  await expect(answers(page).getByRole("button", { name: "Regenerate" })).toBeVisible();
  await tabTo(/^All models/, "Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Search models")).toBeFocused();
  await page.keyboard.type("claude");
  await page.keyboard.press("Enter");
  await expect(modelButton(page)).toHaveAccessibleName("All models, using Claude");
  await tabTo(/^Message$/);
  await page.keyboard.type("again");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("separator")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
  /** Opens a menu and moves to an item with the arrow keys. */
  const choose = async (button: RegExp, item: RegExp, role: "menuitem" | "menuitemcheckbox" = "menuitem") => {
    await tabTo(button, "Shift+Tab");
    await page.keyboard.press("Enter");
    const wanted = page.getByRole(role, { name: item });
    await expect(page.locator("[role^=menuitem]:focus")).toHaveCount(1);
    for (let i = 0; i < 12 && !(await wanted.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
  };
  await choose(/^More actions$/, /^Pin/);
  await choose(/^Chat options/, /^See what gets sent/, "menuitemcheckbox");
  // One from the notebook, and the answer that was just pinned.
  await expect(panel(page).locator("[data-kind=pin]")).toHaveCount(2);
  await page.keyboard.press("Tab");
  await choose(/^Chat options/, /^Hand off/);
  await expect(page.getByLabel("Preview")).toHaveValue(/Use no mouse/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /^Chat options/ })).toBeFocused();
  await page.keyboard.press("Tab");
  await choose(/^Chat options/, /^Paste answer/);
  await page.keyboard.type("Claude");
  await page.keyboard.press("Tab");
  await page.keyboard.type("Pasted by keyboard");
  await tabTo(/^Save answer$/);
  await page.keyboard.press("Enter");
  await expect(answers(page).last()).toContainText("Pasted by keyboard");
});

test("every empty screen says what to do next", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("The next one picks up where the last one stopped.")).toBeVisible();
  await expect(page.getByText("Your chats show up here.")).toBeVisible();
  await page.evaluate(() => { location.hash = "/usage"; });
  await expect(page.getByText("Send a message and it will be counted here")).toBeVisible();
  await page.getByLabel("Search chats").fill("zzz");
  await expect(page.getByText("Try another word")).toBeVisible();
  await page.getByLabel("Search chats").fill("");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Empty one");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByText("No files yet. Choose Add file.")).toBeVisible();
  await page.getByRole("button", { name: "New chat in this project" }).click();
  await expect(page.getByRole("heading", { name: "Ask anything" })).toBeVisible();
  const chat = page.url();
  await page.goto("about:blank");
  await page.goto("/"); // opening the site again goes back to the last chat, not the welcome
  await expect(page).toHaveURL(chat);
  await page.evaluate(() => { location.hash = "/chat/gone"; });
  await expect(page.getByRole("heading", { name: "What are you working on?" })).toBeVisible();
});

test("a new person gets an answer in two steps, and isn't shown too much", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("One chat, all your AIs");
  // Keep this low. Anything new belongs in a menu.
  expect(await page.locator("main").locator("button:visible, a:visible, select:visible").count()).toBeLessThanOrEqual(13);
  await expect(page.getByLabel("Message", { exact: true })).toBeFocused();
  await page.keyboard.type("What is the moon made of?");
  await page.keyboard.press("Enter");
  await expect(answers(page)).toContainText("demo answer");
  await expect(answers(page)).toContainText("not a real one");
  await expect(page.getByText("Preview: sample answers, not from the real AIs")).toBeVisible();
  // Under an answer: copy, ask again, and one menu.
  await expect(answers(page).getByRole("button")).toHaveCount(3);
});
