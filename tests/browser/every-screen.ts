import { expect, type Page } from "@playwright/test";
import { messageMenu, more, note, openPanel, panel, pickModel, send } from "./helpers";

type Check = (name: string) => Promise<void>;

/** Visits every screen and dialog, with awkwardly long names, and runs a check on each. */
export async function everyScreen(page: Page, phone: boolean, check: Check) {
  // Any error or warning from the browser fails the test. The missing page is supposed to be missing.
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !m.text().includes("404")) throw new Error(`The browser said: ${m.text()}`); });
  page.on("pageerror", (e) => { throw e; });
  const longName = "Averyveryverylongprojectnamewithoutanyspaces and then some more words after it";
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Try the sample project" })).toBeVisible();
  await check("welcome");
  await page.getByRole("button", { name: "Try the sample project" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(/mitochondria/);
  await check("empty chat");
  await pickModel(page, "Claude");
  await send(page, `Look at https://example.com/${"long-address-".repeat(12)} please`);
  if (phone) await page.getByRole("button", { name: "Show side list" }).click();
  await more(page, "Test errors");
  await check("error menu");
  await page.getByRole("button", { name: "model_down" }).click();
  await expect(page.getByRole("dialog", { name: "Test errors" })).toHaveCount(0);
  if (phone) await page.keyboard.press("Escape");
  await send(page, "this one fails");
  await check("chat with an error");
  if (phone) {
    await openPanel(page);
    await expect(panel(page)).toBeInViewport();
    await page.waitForTimeout(300);
    await check("what gets sent");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Show side list" }).click();
    await page.waitForTimeout(300);
    await check("menu");
    await page.keyboard.press("Escape");
  }
  await page.getByRole("button", { name: /^(?:All models, using|Model:) / }).click();
  await page.waitForTimeout(200);
  await check("model picker");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.waitForTimeout(200);
  await check("add menu");
  await page.getByRole("menuitem", { name: "Choose a skill" }).click();
  await page.waitForTimeout(250);
  await check("skills");
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await messageMenu(page.locator("article[data-role=assistant]").first(), /^Details/);
  await page.locator("article[data-role=user]").first().getByRole("button", { name: "Edit" }).click();
  await page.waitForTimeout(300);
  await check("editing, with details open");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.locator("main").getByRole("button", { name: /^Chat options/ }).click();
  await page.waitForTimeout(200);
  await check("chat menu");
  await page.keyboard.press("Escape");
  const dialogs = [[/^Chat options/, /^Hand off/, "Close"], [/^Chat options/, /^Paste answer/, "Cancel"], [/^Chat options/, "Rename", "Cancel"], [/^Chat options/, "Delete", "Cancel"]] as const;
  for (const [button, open, close] of dialogs) {
    await page.locator("main").getByRole("button", { name: button }).click();
    await page.getByRole("menuitem", { name: open }).click();
    await page.waitForTimeout(250);
    await check(`${open} dialog`);
    await page.getByRole("dialog").getByRole("button", { name: close }).click();
  }
  await page.locator('main a[href^="#/project/"]').click();
  await page.getByRole("button", { name: "Project options" }).click();
  await page.getByRole("menuitem", { name: "Rename project" }).click();
  await page.getByLabel("Project name").fill(longName);
  await page.getByRole("button", { name: "Rename", exact: true }).click();
  await note(page, "To-do", longName);
  await expect(page.getByLabel("To-dos, number 2")).toBeVisible();
  await check("project");
  await page.getByRole("button", { name: /^cell-notes/ }).click();
  await page.waitForTimeout(250);
  await check("file");
  await page.getByRole("button", { name: "Done" }).click();
  for (const [hash, heading] of [["settings", "Settings"], ["settings/ais", "Settings"], ["settings/saving", "Settings"], ["settings/prompts", "Settings"], ["settings/data", "Settings"], ["usage", "Usage"], ["connectors", "Connectors"], ["style", "Write like me"]] as const) {
    await page.evaluate((h) => { location.hash = `/${h}`; }, hash);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await page.waitForTimeout(100);
    await check(hash);
  }
  await page.goto("/privacy");
  await check("privacy");
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("doesn't exist");
  await check("404");
}
