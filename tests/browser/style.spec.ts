import { expect, test } from "@playwright/test";
import { panel, watchRequests } from "./helpers";

const SAMPLE = "hey Maya!! so i finally finished the poster and it's honestly pretty good lol. i'm gonna bring it tomorrow, don't worry about the tape. also can you grab markers? we're totally gonna win this thing! hey! quick update, the glue didn't dry so i'm gonna redo the corner tonight. it's fine tho!";

test("learn a style, change it, and use it only for writing", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/#/style");
  await page.getByLabel(/^Your writing/).fill("too short");
  await page.getByRole("button", { name: "Learn my style" }).click();
  await expect(page.getByText("at least 40 words. A few")).toBeVisible();
  await page.getByLabel(/^Your writing/).fill(SAMPLE);
  await page.getByRole("button", { name: "Learn my style" }).click();
  const habits = page.getByLabel("Habits");
  await expect(habits).toHaveValue(/lowercase/);
  await habits.fill(`${await habits.inputValue()}\n- Never says "awesome".`);
  await page.getByRole("button", { name: /inviting friends/ }).click();
  await expect(page.getByRole("button", { name: "Write like me" })).toHaveAttribute("aria-pressed", "true");
  await expect(panel(page).locator("[data-kind=skill]", { hasText: "Your writing style" })).toBeVisible();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect.poll(() => requests.length).toBe(1);
  expect(JSON.stringify(requests[0])).toContain("Never says");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  await page.getByLabel("Message", { exact: true }).fill("Explain gravity");
  await expect(page.getByRole("button", { name: "Write like me" })).toHaveAttribute("aria-pressed", "false");
  await page.goto("/#/style");
  await page.getByRole("button", { name: "Forget my style" }).click();
  await expect(habits).toHaveCount(0);
});
