import { expect, test } from "@playwright/test";
import { answers, panel, questions, send, startEmptyChat, watchRequests } from "./helpers";

test("20 messages across 3 models: one request each, pinned rule in every one, and a refresh keeps it all", async ({ page }) => {
  test.setTimeout(90_000);
  const requests = watchRequests(page);
  await startEmptyChat(page);
  const rule = "Always answer in metric units.";
  await send(page, rule);
  await questions(page).first().getByRole("button", { name: "Pin", exact: true }).click();
  await expect(panel(page).locator("[data-kind=pin]")).toHaveCount(1);
  const models = ["demo/thinker", "demo/tiny", "demo/quick"];
  for (let i = 1; i < 20; i++) {
    await page.getByLabel("Model", { exact: true }).selectOption(models[i % 3]!);
    await send(page, `Question number ${i}`);
  }
  expect(requests).toHaveLength(20);
  expect(new Set(requests.map((r) => r.modelId)).size).toBe(3);
  for (const r of requests.slice(1)) expect(r.messages[0]!.content).toContain(rule);
  await expect(page.getByTestId("messages-left")).toHaveText("30 of 50 messages left today");
  await expect(page.getByRole("separator")).toHaveCount(19);

  await page.reload();
  await expect(answers(page)).toHaveCount(20);
  await expect(questions(page)).toHaveCount(20);
  await expect(answers(page).last()).toContainText("demo answer");
  await expect(panel(page).locator("[data-kind=pin]")).toHaveCount(1);
});
