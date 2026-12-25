import { expect, type Locator, type Page } from "@playwright/test";
import type { ChatRequest } from "../../lib/contract";

/** Records every AI request the page makes. */
export function watchRequests(page: Page): ChatRequest[] {
  const requests: ChatRequest[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/chat")) requests.push(r.postDataJSON() as ChatRequest);
  });
  return requests;
}
export const textOf = (r: ChatRequest | undefined) => (r?.messages ?? []).map((m) => m.content).join("\n");

const wide = (page: Page) => (page.viewportSize()?.width ?? 1280) >= 1024;
/** Opens a new chat with one known model and the "What gets sent" panel, which most tests look at. */
export async function startEmptyChat(page: Page) {
  await page.goto("/");
  if (!wide(page)) await page.getByRole("button", { name: "Show side list" }).click();
  await page.getByRole("button", { name: "New chat", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Ask anything", level: 2 }).or(page.getByRole("button", { name: /^Chat options/ })).first()).toBeVisible();
  if (await modelButton(page).count()) await pickModel(page, "ChatGPT");
  if (wide(page)) await openPanel(page);
}
export async function openPanel(page: Page) {
  if (await panelBox(page).isVisible()) return;
  await page.getByRole("button", { name: /^Chat options for/ }).click();
  await page.getByRole("menuitemcheckbox", { name: "See what gets sent" }).click();
  await expect(panelBox(page)).toBeVisible();
}
const panelBox = (page: Page) => page.getByRole("complementary", { name: "What gets sent" }).or(page.getByRole("dialog", { name: "What gets sent" }));
/** Chooses something from the menu under a message. */
export async function messageMenu(message: Locator, item: string | RegExp) {
  await message.getByRole("button", { name: "More actions" }).click();
  await message.page().getByRole("menuitem", { name: item }).click();
}
/** Chooses something from More, at the bottom of the side list. */
export const more = (page: Page, item: string) => menu(page, /^More$/, item);
export async function send(page: Page, text: string, wait = true) {
  await page.getByLabel("Message", { exact: true }).fill(text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
  if (wait) await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible({ timeout: 15_000 });
}
export const answers = (page: Page) => page.locator("article[data-role=assistant]");
export const questions = (page: Page) => page.locator("article[data-role=user]");
export const panel = (page: Page) => page.getByTestId("send-panel");

export const sideList = (page: Page) => page.getByRole("navigation", { name: "Projects and chats" });
/** Chooses an item from a menu button. */
export async function menu(page: Page, button: string | RegExp, item: string | RegExp) {
  await page.getByRole("button", { name: button }).first().click();
  await page.getByRole("menuitem", { name: item }).click();
}
/** Adds something to the notebook on a project's page. */
export async function note(page: Page, kind: "Remember" | "Goal" | "Decision" | "To-do", text: string) {
  await page.getByLabel("Kind").selectOption({ label: kind });
  await page.getByLabel("Add to the notebook").fill(text);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByLabel("Add to the notebook")).toHaveValue("");
}
export const chatMenu = (page: Page, item: string) => menu(page, /^Chat options for/, item);
export async function pickModel(page: Page, name: string) {
  await page.getByRole("button", { name: /^(?:All models, using|Model:) / }).click();
  await page.getByRole("dialog", { name: "Choose a model" }).getByRole("button", { name: new RegExp(`^${name} `) }).first().click();
}
export const modelButton = (page: Page) => page.getByRole("button", { name: /^(?:All models, using|Model:) / });
