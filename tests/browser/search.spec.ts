import { expect, test } from "@playwright/test";
import { answers, startEmptyChat } from "./helpers";

test("search finds a chat from a few words or a typo, and opens it at the right message", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^See an example/ }).click();
  await expect(answers(page)).toHaveCount(3);
  await startEmptyChat(page);
  const box = page.getByLabel("Search chats");
  const results = page.getByRole("region", { name: "Search results" }).getByRole("link");
  // Words from the title and from a message, in no special order.
  await box.fill("the fair chat with bean seeds");
  await expect(results).toHaveCount(1);
  await expect(results.locator("strong").first()).toBeVisible();
  await box.fill("shoping");
  await expect(results).toContainText("Make my shopping list.");
  await results.click();
  const question = page.getByRole("article", { name: "You" }).filter({ hasText: "Make my shopping list." });
  await expect(question).toBeInViewport({ ratio: 1 });
  await expect(question).toBeFocused();
  await expect(page).toHaveURL(/#\/chat\/[^?]+$/);
  // Words that are only in the try that was cut off: that version opens.
  await box.fill("light to grow, but does");
  await expect(results).toContainText("light to grow, but does");
  await results.click();
  await expect(answers(page).last()).toContainText("but does the color");
  await expect(answers(page).last()).toContainText("Incomplete");
});

test("Go to anything opens the message too", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^See an example/ }).click();
  await page.goto("/#/usage");
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByLabel("Search everything").fill("shopping");
  await page.getByRole("region", { name: "Inside chats" }).getByRole("button").click();
  await expect(page.getByRole("article", { name: "You" }).filter({ hasText: "Make my shopping list." })).toBeInViewport({ ratio: 1 });
});
