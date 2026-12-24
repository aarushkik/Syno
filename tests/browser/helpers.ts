import { expect, type Page } from "@playwright/test";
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

export async function startEmptyChat(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start an empty chat" }).click();
  await expect(page.getByLabel("Message", { exact: true })).toBeVisible();
}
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
export const chatMenu = (page: Page, item: string) => menu(page, /^Chat options for/, item);
export async function pickModel(page: Page, name: string) {
  await page.getByRole("button", { name: /^Model: / }).click();
  await page.getByRole("dialog", { name: "Choose a model" }).getByRole("button", { name: new RegExp(`^${name} `) }).first().click();
}
export const modelButton = (page: Page) => page.getByRole("button", { name: /^Model: / });
