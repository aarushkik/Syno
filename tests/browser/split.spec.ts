import { expect, test } from "@playwright/test";
import { answers, panel, startEmptyChat, textOf, watchRequests } from "./helpers";

const PROMPT = "I'm in 10th grade.\n1. Explain photosynthesis\n2. Solve 3x + 5 = 20\n3. Write a haiku about snow";

test("a prompt with several tasks is split across models, joined, and labeled", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  const box = page.getByLabel("Message", { exact: true });
  await box.fill(PROMPT);
  const plan = page.getByRole("region", { name: "Split plan" });
  await expect(plan.getByRole("heading")).toHaveText("3 tasks for 3 AIs. Uses 3 messages.");
  await plan.getByRole("button", { name: "Change" }).click();
  await expect(plan.getByRole("listitem")).toHaveCount(3);
  // The panel shows each part exactly.
  await expect(panel(page).locator("[data-kind=new]")).toContainText("photosynthesis");
  await panel(page).getByLabel(/Your prompt is split/).selectOption("2");
  await expect(panel(page).locator("[data-kind=new]")).toContainText("haiku");
  await plan.getByRole("button", { name: /^Model for part 2/ }).click();
  await page.getByRole("dialog", { name: "Choose a model" }).getByRole("button", { name: /^Gemini / }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(answers(page).getByRole("region", { name: /^Part \d/ })).toHaveCount(3);
  await expect(answers(page).getByRole("region", { name: /^Part 2/ })).toContainText("Gemini");
  await expect(answers(page)).toContainText("joined on this device");
  expect(requests).toHaveLength(3);
  expect(requests[1]!.modelId).toBe("demo/tiny");
  await expect(page.getByTestId("messages-left")).toContainText("47 of 50");
  await page.reload();
  await expect(answers(page).getByRole("region", { name: /^Part \d/ })).toHaveCount(3);
});

test("the example on the start page splits into three, and each AI knows the topic", async ({ page }) => {
  const requests = watchRequests(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Three tasks at once" }).click();
  await expect(page.getByRole("region", { name: "Split plan" }).getByRole("heading")).toHaveText("3 tasks for 3 AIs. Uses 3 messages.");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const parts = answers(page).getByRole("region", { name: /^Part \d/ });
  await expect(parts).toHaveCount(3);
  await expect(answers(page)).toContainText("Answers:");
  await expect(parts.nth(1).getByRole("heading")).toHaveText("Write a haiku about it");
  for (const r of requests) expect(textOf(r)).toContain("Explain photosynthesis");
  await expect(answers(page).getByText("not a real one")).toHaveCount(0);
  // The next answer comes from an AI that already helped, so nobody "took over".
  await page.getByLabel("Message", { exact: true }).fill("thanks");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(answers(page)).toHaveCount(2);
  await expect(page.getByText("took over")).toHaveCount(0);
});

test("splitting can be turned off, and stays off", async ({ page }) => {
  const requests = watchRequests(page);
  await startEmptyChat(page);
  await page.getByLabel("Message", { exact: true }).fill(PROMPT);
  await page.getByRole("button", { name: "Send as one" }).click();
  await expect(page.getByText("This looks like 3 tasks.")).toBeVisible();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(answers(page).getByRole("button", { name: "Regenerate" })).toBeVisible();
  await expect(answers(page)).toContainText("Sample");
  expect(requests).toHaveLength(1);
});

test("a failed part can be tried again without repeating the others", async ({ page }) => {
  const requests = watchRequests(page);
  let failed = false;
  await page.route("**/api/chat", async (route) => {
    if (!failed && route.request().postData()!.includes("haiku")) {
      failed = true;
      return route.fulfill({ body: `${JSON.stringify({ type: "error", code: "model_down", message: "x" })}\n` });
    }
    return route.continue();
  });
  await startEmptyChat(page);
  await page.getByLabel("Message", { exact: true }).fill(PROMPT);
  await expect(page.getByRole("region", { name: "Split plan" })).toBeVisible();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const part = answers(page).getByRole("region", { name: /^Part 3/ });
  await expect(part).toContainText("isn't working right now");
  await part.getByRole("button", { name: "Try this part again" }).click();
  await expect(part).toContainText("White hush on the pines");
  await expect(part).toContainText("Sample");
  await expect(answers(page).getByText("Incomplete")).toHaveCount(0);
  expect(requests).toHaveLength(4);
});
